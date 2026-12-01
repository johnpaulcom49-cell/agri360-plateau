"use client";

import { FormEvent, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bot, Plus, Send, Trash2 } from "lucide-react";
import { RoleGate } from "@/components/role-gate";
import { useToast } from "@/components/toast";
import { apiFetch, ApiError } from "@/lib/api";
import { Badge, Button, Card, EmptyState, LoadingState, PageHeader, Textarea } from "@/components/ui";

interface Conversation { id: string; title: string; context_type: string; updated_at: string }
interface Message { id: string; role: "user" | "assistant" | "system"; content: string; safety_flags: string[] }

function AssistantWorkspace() {
  const { notify } = useToast();
  const queryClient = useQueryClient();
  const [conversationId, setConversationId] = useState<string | null>(null);
  const conversations = useQuery({ queryKey: ["ai-conversations"], queryFn: async () => (await apiFetch<Conversation[]>("/v1/ai/conversations?pageSize=50")).data });
  const activeConversationId = conversationId ?? conversations.data?.[0]?.id ?? null;
  const thread = useQuery({ queryKey: ["ai-thread", activeConversationId], queryFn: async () => (await apiFetch<{ conversation: Conversation; messages: Message[] }>(`/v1/ai/conversations/${activeConversationId}/messages`)).data, enabled: Boolean(activeConversationId) });

  const createConversation = useMutation({ mutationFn: async () => apiFetch<Conversation>("/v1/ai/conversations", { method: "POST", body: JSON.stringify({ title: "New conversation", contextType: "general" }) }), onSuccess: async (result) => { await queryClient.invalidateQueries({ queryKey: ["ai-conversations"] }); setConversationId(result.data.id); }, onError: (error) => notify(error instanceof ApiError ? error.message : "Could not create conversation.", "error") });
  const deleteConversation = useMutation({ mutationFn: async (id: string) => apiFetch(`/v1/ai/conversations/${id}`, { method: "DELETE" }), onSuccess: async () => { setConversationId(null); await queryClient.invalidateQueries({ queryKey: ["ai-conversations"] }); }, onError: (error) => notify(error instanceof Error ? error.message : "Could not delete conversation.", "error") });
  const sendMessage = useMutation({ mutationFn: async (question: string) => apiFetch<Message>(`/v1/ai/conversations/${activeConversationId}/messages`, { method: "POST", body: JSON.stringify({ question }) }), onSuccess: async () => { await Promise.all([queryClient.invalidateQueries({ queryKey: ["ai-thread", activeConversationId] }), queryClient.invalidateQueries({ queryKey: ["ai-conversations"] })]); }, onError: (error) => notify(error instanceof ApiError ? error.message : "The assistant is unavailable.", "error") });

  const send = (event: FormEvent<HTMLFormElement>) => { event.preventDefault(); const form = new FormData(event.currentTarget); const question = String(form.get("question") ?? "").trim(); if (!question) return; sendMessage.mutate(question); event.currentTarget.reset(); };

  return <>
    <PageHeader title="AI Farming Assistant" description="General agricultural guidance for Plateau State. Responses may require professional confirmation." action={<Button onClick={() => createConversation.mutate()} disabled={createConversation.isPending}><Plus className="size-4" /> New chat</Button>} />
    <div className="grid min-h-[35rem] gap-4 lg:grid-cols-[18rem_1fr]">
      <Card className="p-3"><h2 className="mb-3 px-2 text-sm font-semibold">Conversations</h2>{conversations.isLoading ? <LoadingState /> : conversations.data?.length ? <div className="space-y-1">{conversations.data.map((conversation) => <button type="button" key={conversation.id} onClick={() => setConversationId(conversation.id)} className={`w-full rounded-lg px-3 py-2 text-left text-sm ${activeConversationId === conversation.id ? "bg-emerald-50 text-emerald-800" : "hover:bg-zinc-50"}`}><p className="truncate">{conversation.title}</p></button>)}</div> : <EmptyState title="No conversations" />}</Card>
      <Card className="flex min-h-[35rem] flex-col">
        {activeConversationId ? <>
          <div className="mb-4 flex items-center justify-between border-b border-zinc-100 pb-3"><div className="flex items-center gap-2"><Bot className="size-5 text-emerald-700" /><p className="font-semibold">{thread.data?.conversation.title ?? "Agricultural assistant"}</p></div><Button variant="ghost" onClick={() => deleteConversation.mutate(activeConversationId)}><Trash2 className="size-4" /> Delete</Button></div>
          <div className="flex-1 space-y-3 overflow-y-auto">
            {thread.isLoading ? <LoadingState /> : null}
            {thread.data?.messages.length === 0 ? <div className="space-y-3"><EmptyState title="Start a conversation" description="Ask about crops, soil, planting, irrigation or post-harvest handling." /><div className="flex flex-wrap gap-2">{["What should I consider before planting maize?", "How can I reduce post-harvest losses?", "What signs suggest a crop needs expert review?"].map((question) => <Button key={question} variant="secondary" onClick={() => sendMessage.mutate(question)}>{question}</Button>)}</div></div> : null}
            {thread.data?.messages.map((message) => <div key={message.id} className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm ${message.role === "user" ? "ml-auto bg-emerald-700 text-white" : "bg-zinc-100 text-zinc-800"}`}><p className="whitespace-pre-wrap">{message.content}</p>{message.safety_flags?.length ? <div className="mt-2 flex gap-1">{message.safety_flags.map((flag) => <Badge key={flag} tone="warning">{flag}</Badge>)}</div> : null}</div>)}
            {sendMessage.isPending ? <div className="text-sm text-zinc-500">Assistant is responding…</div> : null}
          </div>
          <form className="mt-4 flex gap-2" onSubmit={send}><label className="sr-only" htmlFor="assistant-question">Question</label><Textarea id="assistant-question" name="question" rows={2} required className="min-h-14" placeholder="Ask an agricultural question…" /><Button type="submit" disabled={sendMessage.isPending || !activeConversationId}><Send className="size-4" /> Send</Button></form>
        </> : <EmptyState title="Create a conversation" description="Start a new chat to ask the AI assistant questions." />}
      </Card>
    </div>
  </>;
}

export default function AssistantPage() { return <RoleGate roles={["farmer", "buyer", "expert", "logistics_provider", "storage_manager", "government_admin"]}><AssistantWorkspace /></RoleGate>; }
