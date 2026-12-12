"use client";

import { useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";
import type { User } from "@supabase/supabase-js";

type SourceItem = {
  chunkId: number;
  excerpt: string;
};

type ChatItem = {
  id?: string;
  role: "user" | "assistant";
  content: string;
  sources?: SourceItem[];
};

type Conversation = {
  id: string;
  title: string;
  document_id: string | null;
  created_at: string;
};

function parseAssistantMessage(content: string): {
  content: string;
  sources: SourceItem[];
} {
  try {
    const parsed = JSON.parse(content);
    if (parsed && typeof parsed.answer === "string") {
      return {
        content: parsed.answer,
        sources: Array.isArray(parsed.sources) ? parsed.sources : []
      };
    }
  } catch {
    // Older messages may contain plain text.
  }

  return { content, sources: [] };
}

export default function Home() {
  const fileInput = useRef<HTMLInputElement>(null);

  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isSignup, setIsSignup] = useState(false);

  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [currentConversation, setCurrentConversation] = useState("");
  const [documentId, setDocumentId] = useState("");
  const [fileName, setFileName] = useState("");
  const [extractedText, setExtractedText] = useState("");
  const [pageCount, setPageCount] = useState(0);
  const [documentVersion, setDocumentVersion] = useState(1);

  const [chat, setChat] = useState<ChatItem[]>([]);
  const [question, setQuestion] = useState("");
  const [loading, setLoading] = useState(false);
  const [chatLoading, setChatLoading] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    async function loadSession() {
      const { data } = await supabase.auth.getSession();
      setUser(data.session?.user ?? null);
      setAuthLoading(false);
    }

    loadSession();

    const { data: listener } = supabase.auth.onAuthStateChange(
      (_event, session) => setUser(session?.user ?? null)
    );

    return () => listener.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (user) {
      loadConversations();
    } else {
      setConversations([]);
      setCurrentConversation("");
      setDocumentId("");
      setFileName("");
      setExtractedText("");
      setPageCount(0);
      setDocumentVersion(1);
      setChat([]);
    }
  }, [user]);

  async function getAccessToken() {
    const { data, error } = await supabase.auth.getSession();
    if (error || !data.session?.access_token) {
      throw new Error("Your session expired. Please log in again.");
    }
    return data.session.access_token;
  }

  async function loadConversations() {
    const { data, error } = await supabase
      .from("conversations")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) {
      setMessage(error.message);
      return;
    }

    setConversations(data || []);
  }

  async function handleAuth() {
    if (!email.trim() || !password.trim()) {
      setMessage("Enter your email and password.");
      return;
    }

    setLoading(true);
    setMessage("");

    try {
      if (isSignup) {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: `${window.location.origin}/`
          }
        });

        if (error) throw error;

        setMessage(
          data.session
            ? "Account created successfully!"
            : "Account created! Check your email to confirm your account, then log in."
        );
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email,
          password
        });

        if (error) throw error;
        setMessage("Login successful!");
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Authentication failed.");
    } finally {
      setLoading(false);
    }
  }

  async function handleLogout() {
    await supabase.auth.signOut();
    setMessage("Logged out.");
  }

  function clearCurrentChat() {
    setCurrentConversation("");
    setDocumentId("");
    setFileName("");
    setExtractedText("");
    setPageCount(0);
    setDocumentVersion(1);
    setChat([]);
    setQuestion("");

    if (fileInput.current) fileInput.current.value = "";
  }

  async function createNewChat() {
    clearCurrentChat();
    setMessage("New chat started.");
  }

  async function handleFile(event: React.ChangeEvent<HTMLInputElement>) {
    const selected = event.target.files?.[0];

    if (!selected || !user) return;

    if (!selected.name.toLowerCase().endsWith(".pdf")) {
      setMessage("Please select a PDF file.");
      event.target.value = "";
      return;
    }

    if (selected.size > 10 * 1024 * 1024) {
      setMessage("File size must be below 10 MB.");
      event.target.value = "";
      return;
    }

    setLoading(true);
    setMessage("Uploading and processing PDF...");

    try {
      const token = await getAccessToken();
      const formData = new FormData();
      formData.append("file", selected);

      const response = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000"}/api/documents/upload`,
        {
          method: "POST",
          headers: { Authorization: `Bearer ${token}` },
          body: formData
        }
      );

      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Upload failed");

      let versionGroupId = crypto.randomUUID();
      let versionNumber = 1;
      let oldDocumentId = "";

      if (currentConversation && documentId) {
        const { data: oldDocument, error: oldError } = await supabase
          .from("documents")
          .select("id, version_group_id, version_number")
          .eq("id", documentId)
          .single();

        if (oldError) throw oldError;

        oldDocumentId = oldDocument.id;
        versionGroupId = oldDocument.version_group_id || oldDocument.id;
        versionNumber = (oldDocument.version_number || 1) + 1;
      }

      const { data: document, error: documentError } = await supabase
        .from("documents")
        .insert({
          user_id: user.id,
          file_name: selected.name,
          extracted_text: result.text,
          page_count: result.pageCount,
          version_group_id: versionGroupId,
          version_number: versionNumber,
          is_current: true
        })
        .select()
        .single();

      if (documentError) throw documentError;

      if (oldDocumentId) {
        const { error: updateError } = await supabase
          .from("documents")
          .update({ is_current: false })
          .eq("id", oldDocumentId);

        if (updateError) throw updateError;

        const { error: conversationError } = await supabase
          .from("conversations")
          .update({
            document_id: document.id,
            title: selected.name
          })
          .eq("id", currentConversation);

        if (conversationError) throw conversationError;
      } else {
        const { data: conversation, error: conversationError } = await supabase
          .from("conversations")
          .insert({
            user_id: user.id,
            title: selected.name,
            document_id: document.id
          })
          .select()
          .single();

        if (conversationError) throw conversationError;
        setCurrentConversation(conversation.id);
      }

      setDocumentId(document.id);
      setFileName(selected.name);
      setExtractedText(result.text);
      setPageCount(result.pageCount);
      setDocumentVersion(versionNumber);
      setChat([]);
      setQuestion("");
      setMessage(
        versionNumber > 1
          ? `PDF replaced successfully. Version ${versionNumber} is now current.`
          : "PDF uploaded and saved successfully!"
      );

      await loadConversations();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Upload failed.");
    } finally {
      setLoading(false);
      event.target.value = "";
    }
  }

  async function openConversation(conversation: Conversation) {
    setMessage("Loading conversation...");
    setCurrentConversation(conversation.id);
    setChat([]);
    setQuestion("");

    try {
      const { data: messages, error: messageError } = await supabase
        .from("messages")
        .select("*")
        .eq("conversation_id", conversation.id)
        .order("created_at", { ascending: true });

      if (messageError) throw messageError;

      setChat(
        (messages || []).map(item => {
          if (item.role === "assistant") {
            const parsed = parseAssistantMessage(item.content);
            return {
              id: item.id,
              role: "assistant" as const,
              content: parsed.content,
              sources: parsed.sources
            };
          }

          return {
            id: item.id,
            role: "user" as const,
            content: item.content
          };
        })
      );

      if (conversation.document_id) {
        const { data: document, error: documentError } = await supabase
          .from("documents")
          .select("*")
          .eq("id", conversation.document_id)
          .single();

        if (documentError) throw documentError;

        setDocumentId(document.id);
        setFileName(document.file_name);
        setExtractedText(document.extracted_text);
        setPageCount(document.page_count || 0);
        setDocumentVersion(document.version_number || 1);
      } else {
        setDocumentId("");
        setFileName("");
        setExtractedText("");
        setPageCount(0);
        setDocumentVersion(1);
      }

      setMessage("");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to open chat.");
    }
  }

  async function deleteConversation(conversation: Conversation) {
    const confirmed = window.confirm(
      `Delete "${conversation.title}" and its document history? This cannot be undone.`
    );

    if (!confirmed) return;

    try {
      const { data: documents, error: findError } = await supabase
        .from("documents")
        .select("id, version_group_id")
        .eq("user_id", user!.id)
        .eq("id", conversation.document_id || "");

      if (findError) throw findError;

      const groupId = documents?.[0]?.version_group_id;

      if (groupId) {
        const { error: deleteDocsError } = await supabase
          .from("documents")
          .delete()
          .eq("user_id", user!.id)
          .eq("version_group_id", groupId);

        if (deleteDocsError) throw deleteDocsError;
      } else if (conversation.document_id) {
        const { error: deleteDocError } = await supabase
          .from("documents")
          .delete()
          .eq("user_id", user!.id)
          .eq("id", conversation.document_id);

        if (deleteDocError) throw deleteDocError;
      }

      const { error: deleteConversationError } = await supabase
        .from("conversations")
        .delete()
        .eq("id", conversation.id);

      if (deleteConversationError) throw deleteConversationError;

      if (currentConversation === conversation.id) {
        clearCurrentChat();
      }

      setMessage("Conversation deleted.");
      await loadConversations();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to delete conversation.");
    }
  }

  async function sendQuestion() {
    if (
      !question.trim() ||
      !documentId ||
      !currentConversation ||
      chatLoading ||
      !user
    ) return;

    const currentQuestion = question.trim();
    setQuestion("");

    setChat(prev => [
      ...prev,
      { role: "user", content: currentQuestion }
    ]);

    setChatLoading(true);

    try {
      const { error: userMessageError } = await supabase
        .from("messages")
        .insert({
          conversation_id: currentConversation,
          user_id: user.id,
          role: "user",
          content: currentQuestion
        });

      if (userMessageError) throw userMessageError;

      const token = await getAccessToken();

      const response = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000"}/api/chat`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`
          },
          body: JSON.stringify({
            question: currentQuestion,
            documentId
          })
        }
      );

      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Chat failed");

      const sources = result.sources || [];
      const assistantContent = JSON.stringify({
        answer: result.answer,
        sources
      });

      const { error: assistantMessageError } = await supabase
        .from("messages")
        .insert({
          conversation_id: currentConversation,
          user_id: user.id,
          role: "assistant",
          content: assistantContent
        });

      if (assistantMessageError) throw assistantMessageError;

      setChat(prev => [
        ...prev,
        {
          role: "assistant",
          content: result.answer,
          sources
        }
      ]);
    } catch (error) {
      const errorText = error instanceof Error ? error.message : "Unable to get answer.";

      setChat(prev => [
        ...prev,
        { role: "assistant", content: errorText }
      ]);
    } finally {
      setChatLoading(false);
    }
  }

  if (authLoading) {
    return (
      <main className="flex min-h-screen items-center justify-center">
        Loading ViralLens...
      </main>
    );
  }

  if (!user) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-100 p-5">
        <div className="w-full max-w-md rounded-2xl bg-white p-8 shadow-lg">
          <h1 className="text-3xl font-bold text-indigo-700">ViralLens</h1>
          <p className="mb-7 mt-2 text-sm text-slate-500">AI Document Intelligence</p>

          <h2 className="mb-5 text-xl font-semibold text-slate-900">
            {isSignup ? "Create your account" : "Welcome back"}
          </h2>

          <input
            type="email"
            value={email}
            onChange={e => setEmail(e.target.value)}
            placeholder="Email address"
            className="mb-4 w-full rounded-xl border border-slate-300 bg-white p-3 text-slate-900 placeholder:text-slate-500 outline-none focus:border-indigo-500"
          />

          <input
            type="password"
            value={password}
            onChange={e => setPassword(e.target.value)}
            placeholder="Password"
            className="mb-4 w-full rounded-xl border border-slate-300 bg-white p-3 text-slate-900 placeholder:text-slate-500 outline-none focus:border-indigo-500"
          />

          <button
            onClick={handleAuth}
            disabled={loading}
            className="w-full rounded-xl bg-indigo-600 p-3 font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            {loading ? "Please wait..." : isSignup ? "Sign Up" : "Log In"}
          </button>

          <p className="mt-5 text-center text-sm text-slate-600">
            {isSignup ? "Already have an account?" : "Don't have an account?"}
            <button
              onClick={() => {
                setIsSignup(!isSignup);
                setMessage("");
              }}
              className="ml-2 font-semibold text-indigo-600"
            >
              {isSignup ? "Log In" : "Sign Up"}
            </button>
          </p>

          {message && (
            <p className="mt-4 text-center text-sm text-indigo-700">{message}</p>
          )}
        </div>
      </main>
    );
  }

  return (
    <main className="flex min-h-screen bg-slate-100 text-slate-900">
      <aside className="flex w-72 shrink-0 flex-col border-r bg-white p-5">
        <h1 className="text-2xl font-bold text-indigo-700">ViralLens</h1>
        <p className="mb-6 mt-1 text-xs text-slate-500">AI Document Intelligence</p>

        <button
          onClick={createNewChat}
          className="mb-5 rounded-xl bg-indigo-600 p-3 font-semibold text-white hover:bg-indigo-700"
        >
          + New Chat
        </button>

        <h2 className="mb-3 text-xs font-bold uppercase text-slate-400">
          Chat History
        </h2>

        <div className="flex-1 space-y-2 overflow-y-auto">
          {conversations.map(conversation => (
            <div
              key={conversation.id}
              className={`flex items-center gap-1 rounded-lg ${
                currentConversation === conversation.id
                  ? "bg-indigo-100"
                  : "hover:bg-slate-100"
              }`}
            >
              <button
                onClick={() => openConversation(conversation)}
                className="min-w-0 flex-1 truncate p-3 text-left text-sm"
              >
                {conversation.title}
              </button>

              <button
                onClick={() => deleteConversation(conversation)}
                title="Delete conversation"
                className="px-2 py-2 text-xs text-red-500 hover:text-red-700"
              >
                Delete
              </button>
            </div>
          ))}

          {conversations.length === 0 && (
            <p className="text-sm text-slate-400">No previous chats.</p>
          )}
        </div>

        <div className="mt-5 border-t pt-4">
          <p className="mb-3 break-all text-xs text-slate-500">{user.email}</p>
          <button
            onClick={handleLogout}
            className="w-full rounded-lg border p-2 text-sm hover:bg-slate-100"
          >
            Log Out
          </button>
        </div>
      </aside>

      <section className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center justify-between border-b bg-white p-5">
          <div>
            <h2 className="font-semibold">Chat With Your Documents</h2>
            <p className="text-xs text-slate-500">
              Ask questions and get answers from your PDFs.
            </p>
          </div>

          <span className="rounded-full bg-green-100 px-3 py-1 text-xs text-green-700">
            Private Workspace
          </span>
        </header>

        <div className="flex flex-1 flex-col gap-4 overflow-y-auto p-6">
          {!extractedText && (
            <div className="m-auto text-center">
              <div className="mb-4 text-5xl">✨</div>
              <h3 className="text-xl font-semibold">Welcome to ViralLens</h3>
              <p className="mt-2 text-sm text-slate-500">
                Upload a PDF to start chatting.
              </p>

              <button
                onClick={() => fileInput.current?.click()}
                disabled={loading}
                className="mt-5 rounded-xl bg-indigo-600 px-6 py-3 font-semibold text-white disabled:opacity-50"
              >
                {loading ? "Uploading..." : "Upload PDF"}
              </button>
            </div>
          )}

          {extractedText && (
            <div className="rounded-xl border bg-white p-3 text-sm">
              <strong>📄 {fileName}</strong>
              <span className="ml-2 text-slate-500">{pageCount} pages</span>
              <span className="ml-2 rounded bg-indigo-50 px-2 py-1 text-indigo-700">
                Version {documentVersion}
              </span>
            </div>
          )}

          {chat.map((item, index) => (
            <div
              key={item.id || index}
              className={`max-w-[85%] whitespace-pre-wrap rounded-2xl p-4 text-sm leading-6 ${
                item.role === "user"
                  ? "ml-auto bg-indigo-600 text-white"
                  : "mr-auto bg-white shadow-sm"
              }`}
            >
              <p className="mb-1 text-xs font-semibold">
                {item.role === "user" ? "You" : "ViralLens AI"}
              </p>

              {item.content}

              {item.role === "assistant" && item.sources && item.sources.length > 0 && (
                <div className="mt-4 border-t border-slate-200 pt-3">
                  <p className="mb-2 font-semibold text-indigo-700">
                    📚 Sources ({item.sources.length})
                  </p>

                  {item.sources.map(source => (
                    <details
                      key={source.chunkId}
                      className="mb-2 rounded-lg border border-slate-200 p-3"
                    >
                      <summary className="cursor-pointer font-medium text-indigo-600">
                        Source — Chunk {source.chunkId}
                      </summary>
                      <p className="mt-2 whitespace-pre-wrap text-xs leading-5 text-slate-600">
                        {source.excerpt}
                      </p>
                    </details>
                  ))}
                </div>
              )}
            </div>
          ))}

          {chatLoading && (
            <p className="text-sm text-indigo-600">AI is thinking...</p>
          )}

          {message && <p className="text-sm text-indigo-700">{message}</p>}
        </div>

        <div className="border-t bg-white p-4">
          <input
            ref={fileInput}
            type="file"
            accept=".pdf,application/pdf"
            onChange={handleFile}
            className="hidden"
          />

          <div className="mb-3 flex items-center gap-3">
            <button
              onClick={() => fileInput.current?.click()}
              disabled={loading}
              className="rounded-lg border px-4 py-2 text-sm hover:bg-slate-100 disabled:opacity-50"
            >
              {documentId ? "Replace PDF" : "+ Upload PDF"}
            </button>

            {!extractedText && (
              <span className="text-xs text-slate-400">
                Upload a document before asking questions.
              </span>
            )}
          </div>

          <div className="flex gap-3">
            <input
              value={question}
              onChange={e => setQuestion(e.target.value)}
              onKeyDown={e => {
                if (e.key === "Enter") sendQuestion();
              }}
              disabled={!documentId || chatLoading}
              placeholder="Ask something about your PDF..."
              className="min-w-0 flex-1 rounded-xl border bg-white px-4 py-3 text-sm text-slate-900 placeholder:text-slate-500 outline-none focus:border-indigo-500"
            />

            <button
              onClick={sendQuestion}
              disabled={!documentId || !question.trim() || chatLoading}
              className="rounded-xl bg-indigo-600 px-6 py-3 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              Send
            </button>
          </div>
        </div>
      </section>
    </main>
  );
}