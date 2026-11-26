# Question Paper Studio

Question Paper Studio is a **knowledge engineering practical** that turns subject reference material into a question bank and exam papers. It demonstrates knowledge acquisition, structured representation, rule-based inference, and human review.

## Knowledge engineering workflow

```mermaid
flowchart TD
    A["Create or select a subject"] --> B["Import files, links, or pasted text"]
    B --> C["Extract text and associate it with a topic and source"]
    C --> D["Subject source library"]
    D --> E["Choose all sources or a subset"]
    E --> F["Extract candidate passages and draft questions with answers"]
    M["Add a manual question and answer"] --> K["Subject question bank"]
    K --> L["Select matching saved questions"]
    P["Set question counts, formats, and marks"] --> F
    P --> L
    F --> R["Review the paper draft"]
    L --> R
    R -->|Keep questions| K
    R -->|Replace a question| S["Find another match in the same input set"]
    S --> R
    R -->|Export| T["Student paper PDF and separate answer key PDF"]
```

### Knowledge acquisition and representation

Users label sources by role and optionally by syllabus unit or topic. A syllabus can be imported as source material, and topic labels organize coverage in the generated paper.

| Record | Information stored |
| --- | --- |
| Subject | Subject name, source library, saved questions |
| Source | Title, role, optional topic, extracted text, optional URL |
| Question | Prompt, topic, format, marks, answer, source title, and MCQ options when applicable |
| Paper pattern | Question count and marks per question for each format |

Text-based PDFs are read with PDF.js. CSV rows are rendered with column labels. The app also accepts plain text, Markdown, JSON, and subtitle files. Wikipedia uses its public article extract API. Other public HTTPS webpages can be fetched through the Worker. YouTube import depends on the availability of public captions.

### Inference and review

- **Source mode** normalizes and deduplicates passages from the selected sources. Templates draft MCQs, short answers, and long answers. The engine avoids reusing passages and favors topics with fewer assigned marks, while favoring unused material when regenerating.
- **Question bank mode** selects saved questions that match the requested format and marks. The bank includes manually written questions and questions kept from previous drafts.
- **Shortage handling** reports how many matching questions the system could fill in the affected section.
- **Human validation** lets users inspect the answer and its source, keep the question, or replace it before export. Review is important because template-generated questions and distractors can vary in quality.

**Example rule:** IF a section requests one 10-mark long-answer question AND the selected subject's bank contains a matching saved question, THEN that question is eligible for the section. If the bank cannot fill the section, the builder reports the shortage.

## Technical implementation

| Path | Purpose |
| --- | --- |
| `dist/index.html`, `dist/studio.css` | Browser interface and styling |
| `dist/studio.js` | Source parsing, local storage, question generation, paper assembly, and export |
| `source-worker.mjs` | Cloudflare Worker source for webpage and caption imports |
| `build-worker.py` | Embeds frontend assets into the deployable Worker |
| `dist/server/index.js` | Generated Worker entry point |
| `dist/jspdf.umd.min.js` | Bundled jsPDF dependency for PDF export |

Subjects, imported source text, and saved questions are stored in browser `localStorage`. The question engine runs in the browser and requires no model API key. The Worker handles network imports, and the browser generates both PDF files with jsPDF. Scanned PDFs require externally extracted text. If a webpage or video does not expose readable content, paste the source text or upload a transcript.

## Run locally

Clone the repository and start a static preview with Python 3:

```bash
git clone https://github.com/Ann3e/question-paper-studio.git
cd question-paper-studio
python3 -m http.server 8000 --directory dist
```

Open [http://localhost:8000](http://localhost:8000). The static preview supports the sample subjects, local file imports, the question bank, and PDF export. Worker-backed link imports require the Worker runtime.

To rebuild and run the full application locally, use Python 3 and Node.js with npm:

```bash
python3 build-worker.py
npx wrangler dev dist/server/index.js --compatibility-date 2025-09-01
```

Open the local URL printed by Wrangler.

## Practical demonstration

1. Select **Database Management Systems** and open **Paper builder**.
2. Choose **Source library** and **All sources**. Request two 1-mark MCQs, one 5-mark short answer, and one 10-mark long answer.
3. Generate the **17-mark paper**. Inspect the answers and source titles, then keep all four questions.
4. Open **Question bank → Build paper from question bank** and generate a paper using the same pattern. Increase one section's count to demonstrate shortage handling.
5. Download the student paper and answer key as separate PDFs.
