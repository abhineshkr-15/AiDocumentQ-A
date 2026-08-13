import { GoogleGenAI } from '@google/genai';
import type { AIConfig, ChatMessage, Citation, ConflictDetail, UploadedDocument } from '../types';
import { retrieveRelevantChunks, tokenize } from './retrievalEngine';

/**
 * Fuzzy matches doc name from query text (handles typos like "empolyee sample details sample pdf")
 */
export function findMatchingDocId(query: string, documents: UploadedDocument[]): string | undefined {
  const queryLower = query.toLowerCase();

  for (const doc of documents) {
    const docNameLower = doc.name.toLowerCase();
    if (queryLower.includes(docNameLower)) {
      return doc.id;
    }

    const nameNoExt = docNameLower.replace(/\.[a-z0-9]+$/i, '');
    if (queryLower.includes(nameNoExt)) {
      return doc.id;
    }

    const tokens = nameNoExt.split(/[_\-\s]+/).filter((t) => t.length > 3);
    const matchedTokens = tokens.filter((t) => queryLower.includes(t) || isFuzzySubstring(t, queryLower));

    if (matchedTokens.length >= 2 || (tokens.length === 1 && matchedTokens.length === 1)) {
      return doc.id;
    }
  }

  return undefined;
}

function isFuzzySubstring(token: string, query: string): boolean {
  if (query.includes(token)) return true;
  const tokenPrefix = token.substring(0, 4);
  return query.includes(tokenPrefix) && token.length >= 5;
}

/**
 * Normalizes department typos (e.g. "engineerring" -> "engineering")
 */
function detectTargetDepartment(queryLower: string): string | undefined {
  if (/engineer/i.test(queryLower)) return 'engineering';
  if (/sale/i.test(queryLower)) return 'sales';
  if (/market/i.test(queryLower)) return 'marketing';
  if (/financ/i.test(queryLower)) return 'finance';
  if (/product/i.test(queryLower)) return 'product';
  if (/operat/i.test(queryLower)) return 'operations';
  if (/human|hr/i.test(queryLower)) return 'human resources';
  return undefined;
}

/**
 * Resolves follow-up queries using conversation history
 */
export function resolveFollowUpQuery(query: string, history: ChatMessage[]): { query: string; detectedScopeDocName?: string } {
  if (history.length === 0) return { query };

  const lastUserMsg = [...history].reverse().find((m) => m.sender === 'user');
  if (!lastUserMsg) return { query };

  const queryTrimmed = query.trim();

  // Is this a follow-up? Triggered by specific words OR very short query
  const isFollowUpPattern =
    /^(and|what about|how about|why|in|versus|vs|compared|same|is it|does it)\b/i.test(queryTrimmed) ||
    queryTrimmed.length < 20;

  if (!isFollowUpPattern) {
    const scopeMatch = query.match(/in (?:the )?([a-zA-Z0-9_\-\.\s]+?)(?: only)?(?:,|:|\?|$)/i);
    return { query, detectedScopeDocName: scopeMatch ? scopeMatch[1].trim() : undefined };
  }

  const prevQuery = lastUserMsg.text;

  // Extract main TOPIC from previous question
  // e.g. "What is the refund window in 2024 handbook?" → "refund window"
  const topicMatch = prevQuery.match(
    /(?:what is|summarise|summarize|tell me about|which|how long is|what are|who|how many|give me|list|show me)\s+(?:the\s+)?([^?.]+?)(?:\s+in\s+[^?.]+)?[?.]?$/i
  );
  const previousTopic = topicMatch ? topicMatch[1].replace(/\s+in\s+.+$/i, '').trim() : '';

  // Extract previous SCOPE (doc mentioned in prior question)
  const prevScopeMatch = prevQuery.match(/in (?:the )?([a-zA-Z0-9_\-\.\s]+?)(?: only)?[?.,]?$/i);
  const previousScope = prevScopeMatch ? prevScopeMatch[1].trim() : '';

  // Extract new SCOPE from current follow-up
  const newScopeMatch = query.match(/in (?:the )?([a-zA-Z0-9_\-\.\s]+?)(?: only)?[?.,]?$/i);
  const newScope = newScopeMatch ? newScopeMatch[1].trim() : '';

  let resolvedQuery = query;
  let detectedScopeDocName: string | undefined;

  if (previousTopic) {
    if (newScope && newScope !== previousScope) {
      // "And in the 2023 handbook?" → "What is the refund window in the 2023 handbook?"
      resolvedQuery = `What is the ${previousTopic} in the ${newScope}?`;
      detectedScopeDocName = newScope;
    } else if (/^why\b/i.test(queryTrimmed) || /different|vary|change|conflict/i.test(queryTrimmed)) {
      // "Why is it different?" → "Why is the refund window different across the documents?"
      resolvedQuery = `Why is the ${previousTopic} different across the documents?`;
    } else if (/^(what about|how about)\b/i.test(queryTrimmed)) {
      // "What about the other contract?" → extract new scope
      const aboutMatch = query.match(/(?:what about|how about)\s+(?:the\s+)?([a-zA-Z0-9_\-\.\s]+?)[?.,]?$/i);
      const aboutScope = aboutMatch ? aboutMatch[1].trim() : '';
      resolvedQuery = aboutScope
        ? `What is the ${previousTopic} in ${aboutScope}?`
        : `What is the ${previousTopic}?`;
      detectedScopeDocName = aboutScope || undefined;
    } else {
      // Generic follow-up: inject topic context
      resolvedQuery = `${query} regarding ${previousTopic}`;
      detectedScopeDocName = previousScope || undefined;
    }
  } else if (newScope) {
    detectedScopeDocName = newScope;
  } else if (previousScope) {
    detectedScopeDocName = previousScope;
  }

  return { query: resolvedQuery, detectedScopeDocName };
}

/**
 * Detects conflicts across citations from different documents
 */
export function detectDocumentConflicts(citations: Citation[], query: string): ConflictDetail[] {
  if (citations.length < 2) return [];

  const queryLower = query.toLowerCase();

  // DO NOT trigger policy conflict warnings for employee or page count/location queries
  const isPersonOrMetaQuery = /who|employee|staff|team|department|dept|name|names|personnel|member|pages|page|how many|count|where/i.test(queryLower);
  if (isPersonOrMetaQuery) return [];

  const docGroups = new Map<string, Citation[]>();
  for (const c of citations) {
    if (!docGroups.has(c.docName)) {
      docGroups.set(c.docName, []);
    }
    docGroups.get(c.docName)!.push(c);
  }

  if (docGroups.size < 2) return [];

  const conflicts: ConflictDetail[] = [];

  const patterns = [
    { name: 'Refund Window / Deadline', regex: /(\d+)\s*(business|calendar)?\s*days?\b|\b(\d+)\s*weeks?\b/gi, keywords: ['refund', 'reimbursement', 'window', 'deadline', 'return'] },
    { name: 'Notice Period / Termination', regex: /(\d+)\s*days?\b/gi, keywords: ['notice', 'period', 'termination', 'cancellation', 'severance'] },
    { name: 'Vacation / Leave Days', regex: /(\d+)\s*(paid|vacation|leave)?\s*days?\b/gi, keywords: ['leave', 'vacation', 'holiday', 'days off', 'paid'] },
    { name: 'Liability Cap / Amount', regex: /\$\s*[\d,]+(?:\.\d+)?/gi, keywords: ['liability', 'cap', 'limit', 'aggregate', '$', 'amount'] },
    { name: 'Payment Terms', regex: /net\s*\d+\s*days?/gi, keywords: ['payment', 'terms', 'net', 'billing', 'invoice'] },
  ];

  for (const pattern of patterns) {
    const isRelevantToQuery = pattern.keywords.some((kw) => queryLower.includes(kw));
    if (!isRelevantToQuery) continue;

    const extractedValues: { docName: string; value: string; citation: Citation }[] = [];

    for (const [docName, docCitations] of docGroups.entries()) {
      for (const citation of docCitations) {
        const matches = [...citation.snippet.matchAll(pattern.regex)];
        for (const match of matches) {
          extractedValues.push({
            docName,
            value: match[0].trim(),
            citation,
          });
        }
      }
    }

    const uniqueByDoc = new Map<string, { value: string; citation: Citation }>();
    for (const item of extractedValues) {
      if (!uniqueByDoc.has(item.docName)) {
        uniqueByDoc.set(item.docName, { value: item.value, citation: item.citation });
      }
    }

    const uniqueValuesList = Array.from(uniqueByDoc.entries()).map(([docName, val]) => ({
      docName,
      value: val.value,
      citation: val.citation,
    }));

    const distinctValues = new Set(uniqueValuesList.map((v) => v.value.toLowerCase()));
    if (uniqueValuesList.length >= 2 && distinctValues.size >= 2) {
      conflicts.push({
        topic: pattern.name,
        sources: uniqueValuesList,
        explanation: `Contradiction detected: ${uniqueValuesList.map((s) => `"${s.docName}" specifies ${s.value}`).join(', whereas ')}.`,
      });
    }
  }

  return conflicts;
}

/**
 * Generates grounded answer using Google Gemini API or Local Engine
 */
export async function generateGroundedAnswer(
  rawQuery: string,
  documents: UploadedDocument[],
  history: ChatMessage[],
  scopeDocId: string = 'all',
  config: AIConfig
): Promise<{ text: string; citations: Citation[]; conflicts: ConflictDetail[]; isGrounded: boolean; noInformationFound: boolean }> {
  const { query, detectedScopeDocName } = resolveFollowUpQuery(rawQuery, history);

  let activeScope = scopeDocId;
  
  if (activeScope === 'all') {
    const matchedDocId = findMatchingDocId(query, documents);
    if (matchedDocId) {
      activeScope = matchedDocId;
    } else if (detectedScopeDocName) {
      const matched = documents.find((d) => d.name.toLowerCase().includes(detectedScopeDocName!.toLowerCase()));
      if (matched) activeScope = matched.id;
    }
  }

  const queryLower = query.toLowerCase();
  const isTotalPageCountQuery = /how many pages|total pages|number of pages|page count|how many page|total page/i.test(queryLower);

  // Direct Total Page Count Handler
  if (isTotalPageCountQuery && documents.length > 0) {
    const targetDocs = activeScope !== 'all' 
      ? documents.filter((d) => d.id === activeScope) 
      : documents;

    const pageSummaries: string[] = [];

    for (const doc of targetDocs) {
      let pageCount = doc.pageCount;
      if (!pageCount || pageCount === 0) {
        const maxPageNum = Math.max(0, ...doc.chunks.map((c) => c.pageNumber || 0));
        const pageOfMatch = doc.fullText.match(/Page\s+(\d+)\s+of\s+(\d+)/i);
        if (pageOfMatch) {
          pageCount = parseInt(pageOfMatch[2], 10);
        } else if (maxPageNum > 0) {
          pageCount = maxPageNum;
        }
      }

      if (doc.type === 'pdf') {
        pageSummaries.push(`The document **${doc.name}** contains **${pageCount || '1'} page(s)** in total.`);
      } else {
        pageSummaries.push(`The document **${doc.name}** is a ${doc.type.toUpperCase()} file containing **${doc.sectionCount || doc.chunks.length} section(s)**.`);
      }
    }

    const dummyCitations: Citation[] = targetDocs[0] && targetDocs[0].chunks[0] ? [{
      chunkId: targetDocs[0].chunks[0].id,
      docId: targetDocs[0].id,
      docName: targetDocs[0].name,
      snippet: targetDocs[0].fullText.substring(0, 200),
      pageNumber: targetDocs[0].chunks[0].pageNumber || 1,
      relevanceScore: 1.0,
    }] : [];

    return {
      text: pageSummaries.join('\n\n'),
      citations: dummyCitations,
      conflicts: [],
      isGrounded: true,
      noInformationFound: false,
    };
  }

  const citations = retrieveRelevantChunks(query, documents, activeScope, 10);

  if (citations.length === 0) {
    return {
      text: `I could not find any information relevant to "${rawQuery}" in the uploaded documents. Please verify that your uploaded documents contain details on this topic.`,
      citations: [],
      conflicts: [],
      isGrounded: true,
      noInformationFound: true,
    };
  }

  const conflicts = detectDocumentConflicts(citations, query);

  if (config.provider === 'gemini' && config.apiKey.trim()) {
    try {
      const ai = new GoogleGenAI({ apiKey: config.apiKey });
      const promptContext = citations
        .map(
          (c, idx) =>
            `[Source ${idx + 1}] Document: "${c.docName}" | ${c.pageNumber ? `Page ${c.pageNumber}` : `Section: "${c.sectionHeader}"`}\nExcerpt: "${c.snippet}"`
        )
        .join('\n\n');

      const systemPrompt = `You are a strict, grounded AI Document Q&A Assistant like ChatGPT.
Rules:
1. Answer the user's question ONLY using the provided Source Excerpts.
2. Provide a clean, concise, direct answer matching the EXACT user request. If asked which page a topic/item is on, state the page number directly.
3. DO NOT dump raw text excerpts, header rows, or unrequested metadata unless specifically asked.
4. DO NOT use outside knowledge or speculate. If the sources do not contain the answer, state strictly: "Information not found in the uploaded documents."
5. If sources conflict with each other (e.g. differing dates, values, notice periods), explicitly list each conflicting value alongside its document name.`;

      const userPrompt = `Context Passages:\n${promptContext}\n\nQuestion: ${query}`;

      const response = await ai.models.generateContent({
        model: config.model || 'gemini-2.5-flash',
        contents: [
          { role: 'user', parts: [{ text: systemPrompt + '\n\n' + userPrompt }] },
        ],
      });

      const responseText = response.text || 'No response generated.';
      const noInfo = responseText.toLowerCase().includes('information not found') || responseText.toLowerCase().includes('cannot find');

      return {
        text: responseText,
        citations,
        conflicts,
        isGrounded: true,
        noInformationFound: noInfo,
      };
    } catch (err: any) {
      console.warn('Gemini API call failed, falling back to grounded local engine:', err);
    }
  }

  const localAnswer = generateLocalGroundedAnswer(query, citations, conflicts, documents);

  return {
    text: localAnswer.text,
    citations,
    conflicts,
    isGrounded: true,
    noInformationFound: localAnswer.noInfo,
  };
}

/**
 * Local rule-based grounded answer synthesizer with clean, direct ChatGPT-style answers
 */
function generateLocalGroundedAnswer(
  query: string,
  citations: Citation[],
  _conflicts: ConflictDetail[],
  documents: UploadedDocument[]
): { text: string; noInfo: boolean } {
  if (citations.length === 0) {
    return {
      text: 'Information not found in the uploaded documents.',
      noInfo: true,
    };
  }

  const queryLower = query.toLowerCase();

  // 1. Total Page Count Handler
  const isTotalPageCountQuery = /how many pages|total pages|number of pages|page count|how many page|total page/i.test(queryLower);
  if (isTotalPageCountQuery) {
    const docNameFromCitation = citations[0].docName;
    const docObj = documents.find((d) => d.name === docNameFromCitation) || documents[0];
    let pageCount = docObj?.pageCount;

    if (!pageCount || pageCount === 0) {
      const pageOfMatch = docObj?.fullText.match(/Page\s+(\d+)\s+of\s+(\d+)/i);
      if (pageOfMatch) {
        pageCount = parseInt(pageOfMatch[2], 10);
      } else {
        const maxPageNum = Math.max(0, ...docObj.chunks.map((c) => c.pageNumber || 0));
        pageCount = maxPageNum > 0 ? maxPageNum : 1;
      }
    }

    return {
      text: `The document **${docObj?.name || docNameFromCitation}** contains **${pageCount} page(s)** in total.`,
      noInfo: false,
    };
  }

  // 2. Specific Topic Page Location Query Handler (e.g. "which page is remote radio in?", "page number of remote ratio")
  const isTopicPageLocationQuery = /which page|what page|page number|in which page|on what page|page #|page of/i.test(queryLower) && !isTotalPageCountQuery;
  if (isTopicPageLocationQuery && citations.length > 0) {
    const topCitation = citations[0];
    const pageStr = topCitation.pageNumber 
      ? `**Page ${topCitation.pageNumber}**` 
      : topCitation.sectionHeader 
      ? `**${topCitation.sectionHeader}**` 
      : 'the document';

    const topicMatch = query.match(/(?:page number of|which page|what page|in which page|page number for|where is|on what page) (?:is |was |for |in )?([^?.,]+)/i);
    const rawTopic = topicMatch ? topicMatch[1].replace(/in [^?.]+/i, '').trim() : '';
    const topicName = rawTopic ? capitalize(rawTopic) : 'The requested item';

    return {
      text: `${topicName} is located on ${pageStr} of **${topCitation.docName}**.`,
      noInfo: false,
    };
  }

  const isPersonQuery = /who|employee|staff|team|department|dept|members|people|personnel|name|names/i.test(queryLower);
  const targetDept = detectTargetDepartment(queryLower);

  const docGroupMap = new Map<string, Citation[]>();
  for (const c of citations) {
    if (!docGroupMap.has(c.docName)) {
      docGroupMap.set(c.docName, []);
    }
    docGroupMap.get(c.docName)!.push(c);
  }

  // 3. Employee Name List Queries (ChatGPT-style)
  if (isPersonQuery) {
    const allEmployees: EmployeeRecord[] = [];

    for (const [, docCitations] of docGroupMap.entries()) {
      const combinedText = docCitations.map((c) => c.snippet).join(' ');
      const employees = extractEmployeeRecords(combinedText, targetDept);
      for (const emp of employees) {
        if (!allEmployees.some((e) => e.name.toLowerCase() === emp.name.toLowerCase())) {
          allEmployees.push(emp);
        }
      }
    }

    if (allEmployees.length > 0) {
      const deptNameStr = targetDept ? capitalize(targetDept) : 'requested';
      const nameListFormatted = allEmployees
        .map((emp) => `• **${emp.name}**`)
        .join('\n');

      const cleanText = `Here are the names of all the employees in the **${deptNameStr}** department from the provided document:\n\n${nameListFormatted}`;

      return {
        text: cleanText,
        noInfo: false,
      };
    }
  }

  // 4. Specific Key Policy / Fact Extraction (Refund, Notice, Leave, Payment, Salary)
  const policyAnswer = extractCleanPolicyOrFactAnswer(queryLower, docGroupMap);
  if (policyAnswer) {
    return {
      text: policyAnswer,
      noInfo: false,
    };
  }

  // 5. Generic Clean Sentence Extractor (Removes header noise, outputs crisp bullet points)
  const outputSections: string[] = [];

  for (const [docName, docCitations] of docGroupMap.entries()) {
    const combinedText = docCitations.map((c) => c.snippet).join(' ');
    const queryTokens = tokenize(query);
    const cleanedSentences = extractCleanFactualSentences(combinedText, queryTokens);
    
    if (cleanedSentences.length > 0) {
      const sentenceList = cleanedSentences.map((s) => `• ${s}`).join('\n');
      outputSections.push(docGroupMap.size > 1 ? `**${docName}**:\n${sentenceList}` : sentenceList);
    } else {
      const preview = combinedText.substring(0, 200).trim();
      outputSections.push(`"${preview}..."`);
    }
  }

  const mainText = outputSections.join('\n\n');

  return {
    text: mainText,
    noInfo: outputSections.length === 0,
  };
}

/**
 * Extracts ultra-clean facts for key policy questions (Refund, Notice Period, Leave, Payment Terms, Salary)
 */
function extractCleanPolicyOrFactAnswer(
  queryLower: string,
  docGroupMap: Map<string, Citation[]>
): string | undefined {
  // Refund Window
  if (/refund|reimbursement|claim window|return policy/i.test(queryLower)) {
    const items: string[] = [];
    for (const [docName, citations] of docGroupMap.entries()) {
      const fullText = citations.map((c) => c.snippet).join(' ');
      const match = fullText.match(/(\d+)\s*(business|calendar)?\s*days?\b/i);
      if (match) {
        const timeStr = match[0].endsWith('s') ? match[0] : `${match[0]}s`;
        items.push(`• **${docName}**: The refund window for expense claims is **${timeStr}**.`);
      }
    }
    if (items.length > 0) return items.join('\n');
  }

  // Notice Period / Termination
  if (/notice|termination|cancellation|longer notice/i.test(queryLower)) {
    const isContractQuery = /contract/i.test(queryLower);
    const noticeDetails: { docName: string; days: number; text: string }[] = [];

    for (const [docName, citations] of docGroupMap.entries()) {
      if (isContractQuery && !/contract|supplier|alpha|beta/i.test(docName)) {
        continue;
      }
      const fullText = citations.map((c) => c.snippet).join(' ');
      const match = fullText.match(/(\d+)\s*days?\b/i);
      if (match) {
        const timeStr = match[0].endsWith('s') ? match[0] : `${match[0]}s`;
        noticeDetails.push({ docName, days: parseInt(match[1], 10), text: timeStr });
      }
    }

    if (noticeDetails.length > 0) {
      if (/longer|which|compare|vs|versus/i.test(queryLower) && noticeDetails.length >= 2) {
        const sorted = [...noticeDetails].sort((a, b) => b.days - a.days);
        const longest = sorted[0];
        const shorter = sorted[1];
        return `**${longest.docName}** has the longer notice period (**${longest.text}**), compared to **${shorter.docName}** (**${shorter.text}**).`;
      }
      return noticeDetails.map((n) => `• **${n.docName}**: Notice period is **${n.text}**`).join('\n');
    }
  }

  // Leave / Vacation Policy
  if (/leave|vacation|pto|holiday|days off/i.test(queryLower)) {
    const items: string[] = [];
    for (const [docName, citations] of docGroupMap.entries()) {
      const fullText = citations.map((c) => c.snippet).join(' ');
      const daysMatch = fullText.match(/(\d+)\s*(paid|vacation|leave)?\s*days?\b/i);
      const rolloverMatch = fullText.match(/(\d+)\s*(unused|leave|rollover)?\s*days?\b/i);

      if (daysMatch) {
        const daysStr = daysMatch[0].endsWith('s') ? daysMatch[0] : `${daysMatch[0]}s`;
        items.push(`• **${docName}**: Staff receive **${daysStr}** per calendar year.`);
      }
      if (rolloverMatch && !items.some((i) => i.includes(rolloverMatch[0]))) {
        const rollStr = rolloverMatch[0].endsWith('s') ? rolloverMatch[0] : `${rolloverMatch[0]}s`;
        items.push(`• Up to **${rollStr}** can be carried over to the following year.`);
      }
    }
    if (items.length > 0) return items.join('\n');
  }

  // Payment Terms
  if (/payment|terms|net\s*\d+|invoice|billing/i.test(queryLower)) {
    const items: string[] = [];
    for (const [docName, citations] of docGroupMap.entries()) {
      const fullText = citations.map((c) => c.snippet).join(' ');
      const match = fullText.match(/net\s*\d+\s*days?/i);
      if (match) {
        const timeStr = match[0].endsWith('s') ? match[0] : `${match[0]}s`;
        items.push(`• **${docName}**: Payment terms are **${timeStr}** from invoice receipt.`);
      }
    }
    if (items.length > 0) return items.join('\n');
  }

  return undefined;
}

/**
 * Clean factual sentence extractor (filters header noise, raw EMP rows, and returns crisp bullet points)
 */
function extractCleanFactualSentences(text: string, queryTokens: string[]): string[] {
  const clean = text
    .replace(/Internal\s+Document\s+Page\s+\d+\s+of\s+\d+/gi, '')
    .replace(/Emp\s+ID\s+Employee\s+Name\s+Department\s+Job\s+Title\s+Email\s+Address\s+Hire\s+Date\s+Salary\s+Rating\s+Status/gi, '')
    .replace(/EMP-\d+\s+[A-Z][a-z]+\s+[A-Z][a-z]+[^\n.]+/g, '')
    .replace(/\s+/g, ' ');

  const rawSentences = clean.split(/(?<=[.?!])\s+|\n+/);
  const relevant: string[] = [];

  for (const s of rawSentences) {
    const trimmed = s.trim();
    if (trimmed.length < 15 || trimmed.length > 250) continue;
    if (/^(EMP|ID|TOTAL|AVG|STATUS|HIRING|REPORT|PAGE)/i.test(trimmed)) continue;

    const sTokens = new Set(tokenize(trimmed));
    let matches = 0;
    for (const qt of queryTokens) {
      if (sTokens.has(qt)) matches++;
    }

    if (matches > 0) {
      if (!relevant.includes(trimmed)) {
        relevant.push(trimmed);
      }
    }
  }

  return relevant.slice(0, 3);
}

interface EmployeeRecord {
  id?: string;
  name: string;
  dept: string;
  role: string;
  email?: string;
}

/**
 * Robust Email-Anchored PDF Employee Table Extractor
 */
function extractEmployeeRecords(text: string, filterDept?: string): EmployeeRecord[] {
  const records: EmployeeRecord[] = [];

  const cleanText = text
    .replace(/Internal\s+Document\s+Page\s+\d+\s+of\s+\d+/gi, '')
    .replace(/Emp\s+ID\s+Employee\s+Name\s+Department\s+Job\s+Title\s+Email\s+Address\s+Hire\s+Date\s+Salary\s+Rating\s+Status/gi, '');

  const knownDepts = ['Engineering', 'Sales', 'Marketing', 'Finance', 'Product', 'Operations', 'HR', 'Human Resources'];

  const emailRegex = /([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/g;
  const emailMatches = [...cleanText.matchAll(emailRegex)];

  for (const match of emailMatches) {
    const email = match[1];
    const emailIndex = match.index || 0;
    
    const preWindow = cleanText.substring(Math.max(0, emailIndex - 150), emailIndex);

    let dept = knownDepts.find((d) => preWindow.toLowerCase().includes(d.toLowerCase()));
    if (!dept) continue;

    if (filterDept && !dept.toLowerCase().includes(filterDept.toLowerCase())) {
      continue;
    }

    const deptRegex = new RegExp(`\\b${dept}\\b`, 'i');
    const deptMatch = preWindow.match(deptRegex);

    if (deptMatch && deptMatch.index !== undefined) {
      const namePart = preWindow.substring(0, deptMatch.index).trim();
      const rolePart = preWindow.substring(deptMatch.index + deptMatch[0].length).trim();

      const nameWords = namePart.split(/\s+/).filter((w) => /^[A-Z][a-zA-Z'\-]*$/.test(w) && !/^(EMP-\d+|Active|Status|Rating|Salary|Date|Hire|ID|Emp)$/i.test(w));
      
      if (nameWords.length >= 2) {
        const name = nameWords.slice(-2).join(' ');
        const role = rolePart.replace(/\d+/g, '').replace(/\$/g, '').trim() || 'Team Member';

        if (!records.some((r) => r.name.toLowerCase() === name.toLowerCase())) {
          records.push({ name, dept, role, email });
        }
      }
    }
  }

  return records;
}

function capitalize(str: string): string {
  return str.charAt(0).toUpperCase() + str.slice(1);
}
