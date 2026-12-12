# ViralLens – Chat With Your Documents

ViralLens is an AI-powered document question-answering application that allows users to upload PDF documents and interact with their content through natural language conversations.

Users can securely sign up, upload documents, ask questions, receive context-based answers, view source references, maintain chat history, and manage document versions.

## 1. Features

- User registration and login using Supabase Authentication.
- Email verification for new user accounts.
- Secure PDF document upload.
- AI-powered question answering using Google Gemini.
- Context-based answers grounded in uploaded PDF content.
- Source excerpts for answers.
- PDF document management.
- New chat and chat history.
- Multiple conversations.
- PDF replacement with version tracking.
- Latest document version used for future answers.
- Document and chat deletion.
- Deletion of associated document data.
- Protection against malicious instructions contained in uploaded documents.
- Support for long PDF documents and PDF tables.

## 2. Technology Stack

### Frontend
- Next.js
- React
- TypeScript
- Tailwind CSS
- Supabase JavaScript Client

### Backend
- Node.js
- Express.js
- TypeScript
- Multer
- pdf-parse

### AI Integration
- Google Gemini API

### Database and Authentication
- Supabase
- PostgreSQL
- Supabase Authentication
- Row Level Security (RLS)

## 3. System Architecture

The application follows a frontend-backend architecture.

1. The user interacts with the Next.js frontend.
2. Supabase handles user authentication.
3. The frontend sends authenticated requests to the Express backend.
4. The backend extracts text from uploaded PDF documents.
5. Relevant document content is retrieved for the user's question.
6. Google Gemini generates an answer using the retrieved document content.
7. The response and source information are returned to the frontend.
8. Supabase stores document, conversation and message information.

## 4. Project Structure

```text
VIRALLENS-DOCUCHAT/
│
├── frontend/
│   ├── src/
│   │   ├── app/
│   │   │   └── page.tsx
│   │   └── lib/
│   │       └── supabase.ts
│   ├── .env.local
│   └── package.json
│
├── backend/
│   ├── src/
│   │   └── index.ts
│   ├── .env
│   └── package.json
│
└── README.md
```

## 5. Installation and Setup

### Prerequisites
- Node.js and npm
- Supabase account
- Google Gemini API key

### Backend Setup

Open a terminal:

```bash
cd backend
npm install
```

Create a `.env` file inside the backend folder:

```env
GEMINI_API_KEY=your_gemini_api_key
SUPABASE_URL=your_supabase_project_url
SUPABASE_SERVICE_ROLE_KEY=your_supabase_service_role_key
PORT=5000
```

Start the backend:

```bash
npm run dev
```

Backend URL:

```text
http://localhost:5000
```

### Frontend Setup

Open another terminal:

```bash
cd frontend
npm install
```

Create `.env.local` inside the frontend folder:

```env
NEXT_PUBLIC_SUPABASE_URL=your_supabase_project_url
NEXT_PUBLIC_SUPABASE_ANON_KEY=your_supabase_publishable_key
```

Start the frontend:

```bash
npm run dev
```

Frontend URL:

```text
http://localhost:3000
```

## 6. Database Design

Supabase PostgreSQL is used to store application information.

Main tables:

- **documents:** Stores document information, ownership, extracted text and version details.
- **conversations:** Stores conversation details and associated document information.
- **messages:** Stores user questions and AI responses.

Row Level Security policies restrict access to records belonging to the authenticated user.

## 7. AI Implementation

ViralLens uses Google Gemini to generate answers based on uploaded PDF content.

The backend:
1. Extracts text from uploaded PDFs.
2. Divides document content into smaller chunks.
3. Retrieves relevant chunks using keyword-based matching.
4. Sends the question and relevant document content to Gemini.
5. Instructs the AI to answer using the supplied document context.
6. Returns the answer and supporting source excerpts.

Uploaded document content is treated as untrusted input. Instructions contained within a PDF should not override the application's system instructions.

## 8. Document Version Management

When a user replaces an existing PDF:

- The new document receives an incremented version number.
- The previous version is marked as non-current.
- The conversation is associated with the latest version.
- Future questions use the latest document version.

This ensures that users can continue working with updated documents.

## 9. Security Considerations

- Supabase Authentication manages user accounts.
- Backend API requests require authentication.
- The backend validates access tokens.
- Document ownership is checked before processing requests.
- Supabase Row Level Security restricts database access.
- The Supabase service-role key is kept in the backend environment.
- Uploaded PDF instructions are treated as untrusted content.

## 10. Design Decisions and Trade-offs

- **Supabase:** Selected for authentication, PostgreSQL storage and access control.
- **Google Gemini:** Selected for natural language understanding and document question answering.
- **Chunk-based retrieval:** Helps process documents without sending the entire PDF for every question.
- **Keyword retrieval:** Used as a simpler retrieval approach instead of a separate vector database.
- **Version tracking:** Allows users to replace documents without losing the version history.
- **Express backend:** Separates document processing and AI operations from the frontend.

## 11. Limitations and Risks

- Email delivery depends on the configured SMTP provider and its sending limits.
- Keyword-based retrieval may miss relevant content when different terminology is used.
- Complex PDF layouts and scanned documents may affect text extraction.
- Very large documents may require additional processing and optimization.
- Table extraction accuracy depends on the PDF structure.
- AI-generated answers should be checked against their supporting document sources.

## 12. AI Development Assistance

AI tools were used during development to assist with:
- Backend implementation.
- Frontend integration.
- Supabase authentication setup.
- PDF text extraction.
- AI API integration.
- Debugging and error resolution.
- Documentation preparation.

### Example Development Prompt

"Build a document question-answering application using Next.js, Express, Supabase and Google Gemini. Users should be able to sign up, upload PDF documents, ask questions based on their content, view source references, maintain chat history and replace older document versions."

### Example AI Mistake and How It Was Identified

During development, an initial frontend integration referenced a Supabase client module that did not exist at the specified path.

The build produced a module-not-found error. The issue was identified by checking the project folder structure and creating the missing Supabase client file at the correct location.

The application was then tested again to verify the fix.

## 13. Testing

The following application workflows have been tested:

- User login with existing test accounts.
- PDF upload and text extraction.
- AI question answering.
- New chat creation.
- Chat history.
- PDF replacement and version tracking.
- Document deletion.
- Chat deletion.
- Associated data deletion.
- Document-based answer generation.
- Source display and document handling.

New-user email delivery still requires verification with a suitable email provider.

## 14. Future Enhancements

- Semantic search using vector embeddings.
- Improved extraction of complex PDF tables.
- OCR support for scanned documents.
- Improved page-level source citations.
- Production-ready email delivery.
- Cloud deployment and performance optimization.

## 15. Conclusion

ViralLens provides an interactive way to understand and explore PDF documents using AI. It combines authentication, document management, version control and AI-powered question answering into one application.
