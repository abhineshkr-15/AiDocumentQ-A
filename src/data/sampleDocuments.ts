import { chunkDocument, parseTextOrMarkdown } from '../services/documentParser';
import type { UploadedDocument } from '../types';

export const SAMPLE_DOC_1_CONTENT = `# 2023 Employee Handbook & Policy Guide

## Section 1: Overview
This handbook governs workplace policies for all full-time employees joining in the 2023 calendar year.

## Section 2: Employee Leave Policy
Full-time employees are entitled to 15 paid vacation days per calendar year. Sick leave is capped at 7 days annually with medical certification required for absences exceeding 3 consecutive days.

## Section 3: Expense Reimbursement & Refund Window
All business-related expenses incurred by staff must be submitted within a 14 business day refund window from the date of purchase. Receipts are mandatory for any claim above $25.

## Section 4: Termination & Notice Period
Either party may terminate employment by providing a written notice period of 30 days. Severance pay applies to non-performance layoffs after 1 year of service.
`;

export const SAMPLE_DOC_2_CONTENT = `# 2024 Employee Handbook & Policy Guide

## Section 1: Executive Overview
Updated operational rules for the 2024 calendar year, superseding all prior documentation.

## Section 2: Employee Leave Policy
In the 2024 handbook only, full-time employees are granted an enhanced leave benefit of 22 paid vacation days per year. Parental leave is expanded to 12 weeks fully paid.

## Section 3: Expense Reimbursement & Refund Window
The deadline for expense claims and refund windows has been extended: staff now have a 30 calendar day refund window to submit all expense reports and claim reimbursements.

## Section 4: Termination & Notice Period
Standard termination clause: employment separation requires a mandatory written notice period of 60 days for managerial roles and 45 days for technical individual contributors.
`;

export const SAMPLE_DOC_3_CONTENT = `SUPPLIER MASTER SERVICES AGREEMENT - CONTRACT ALPHA

1. PARTIES & DURATION
This Agreement is entered into between Acme Corporation and Alpha Logistics Inc. Valid from Jan 1, 2024 to Dec 31, 2026.

2. PAYMENT TERMS & BILLING
Alpha Logistics shall bill Acme Corp monthly. Payment terms are Net 30 days from receipt of invoice. Late payments accrue interest at 1.5% per month.

3. NOTICE PERIOD & CANCELLATION
Either party may terminate Contract Alpha without cause by delivering a formal written notice period of 45 days.

4. LIABILITY & INDEMNIFICATION
The total aggregate liability under Contract Alpha is capped at $500,000 for any single incident or sequence of related events.
`;

export const SAMPLE_DOC_4_CONTENT = `SUPPLIER MASTER SERVICES AGREEMENT - CONTRACT BETA

1. PARTIES & DURATION
This Agreement is entered into between Acme Corporation and Beta Freight Solutions. Effective date: March 15, 2024.

2. PAYMENT TERMS & BILLING
Beta Freight Solutions invoices bi-weekly. Payment terms are Net 60 days following invoice verification.

3. NOTICE PERIOD & CANCELLATION
Contract Beta requires a longer notice period: either party must provide a mandatory written notice period of 90 days prior to contract termination.

4. LIABILITY & INDEMNIFICATION
Beta Freight Solutions provides an elevated liability cap: aggregate liability for Contract Beta is capped at $1,000,000.
`;

export function getSampleDocuments(): UploadedDocument[] {
  const docs = [
    { name: '2023_Employee_Handbook.md', type: 'md' as const, content: SAMPLE_DOC_1_CONTENT },
    { name: '2024_Employee_Handbook.md', type: 'md' as const, content: SAMPLE_DOC_2_CONTENT },
    { name: 'Supplier_Contract_Alpha.txt', type: 'txt' as const, content: SAMPLE_DOC_3_CONTENT },
    { name: 'Supplier_Contract_Beta.txt', type: 'txt' as const, content: SAMPLE_DOC_4_CONTENT },
  ];

  return docs.map((doc, idx) => {
    const docId = `sample_doc_${idx + 1}`;
    const parsed = parseTextOrMarkdown(doc.content);
    const chunks = chunkDocument(docId, doc.name, parsed, doc.type);

    return {
      id: docId,
      name: doc.name,
      type: doc.type,
      size: doc.content.length,
      uploadedAt: new Date(Date.now() - (4 - idx) * 3600000),
      sectionCount: parsed.sections ? parsed.sections.length : 1,
      chunks,
      fullText: parsed.fullText,
    };
  });
}
