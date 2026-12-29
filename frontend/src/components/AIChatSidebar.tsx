"use client";

import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import {
	requestBoardChat,
	type BoardChatHistoryMessage,
} from "@/lib/api";
import type { BoardData } from "@/lib/kanban";

type AIChatSidebarProps = {
	onBoardUpdated: (board: BoardData) => void;
};

export const AIChatSidebar = ({ onBoardUpdated }: AIChatSidebarProps) => {
	const [messages, setMessages] = useState<BoardChatHistoryMessage[]>([]);
	const [question, setQuestion] = useState("");
	const [isSending, setIsSending] = useState(false);
	const [error, setError] = useState<string | null>(null);

	const messagesRef = useRef<HTMLDivElement>(null);

	useEffect(() => {
		if (messagesRef.current) {
			messagesRef.current.scrollTop = messagesRef.current.scrollHeight;
		}
	}, [messages]);

	const hasMessages = useMemo(() => messages.length > 0, [messages]);

	const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
		event.preventDefault();
		const trimmed = question.trim();
		if (!trimmed || isSending) {
			return;
		}

		const history = [...messages];
		const userMessage: BoardChatHistoryMessage = { role: "user", content: trimmed };

		setMessages((prev) => [...prev, userMessage]);
		setQuestion("");
		setError(null);
		setIsSending(true);

		try {
			const response = await requestBoardChat(trimmed, history);
			setMessages((prev) => [
				...prev,
				{ role: "assistant", content: response.assistant_message },
			]);
			onBoardUpdated(response.board);
		} catch (error) {
			if (error instanceof Error && error.message.trim()) {
				setError(error.message);
			} else {
				setError("AI request failed. Check API key/model and try again.");
			}
		} finally {
			setIsSending(false);
		}
	};

	return (
		<aside className="rounded-3xl border border-[var(--stroke)] bg-white/95 shadow-[var(--shadow)] backdrop-blur lg:grid lg:grid-cols-[180px_minmax(0,1fr)_380px]">
			<header className="border-b border-[var(--stroke)] px-6 py-4 lg:border-b-0 lg:border-r">
				<p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-[var(--gray-text)]">
					AI Assistant
				</p>
				<h2 className="mt-1 text-base font-semibold text-[var(--navy-dark)]">Board Chat</h2>
			</header>

			<div
				ref={messagesRef}
				className="h-[180px] overflow-y-auto px-4 py-4"
				data-testid="ai-chat-messages"
			>
				{hasMessages ? (
					<div className="space-y-3">
						{messages.map((message, index) => (
							<div
								key={`${message.role}-${index}`}
								className={`rounded-2xl px-3 py-2 text-sm leading-5 ${message.role === "assistant"
									? "bg-[var(--surface)] text-[var(--navy-dark)]"
									: "bg-[var(--primary-blue)]/10 text-[var(--navy-dark)]"
									}`}
							>
								{message.content}
							</div>
						))}
					</div>
				) : (
					<p className="text-sm text-[var(--gray-text)]">
						Ask the AI to create, move, edit, or delete cards.
					</p>
				)}
			</div>

			<form className="border-t border-[var(--stroke)] p-4 lg:border-l lg:border-t-0" onSubmit={handleSubmit}>
				<textarea
					value={question}
					onChange={(event) => setQuestion(event.target.value)}
					placeholder="Try: Move card-1 to Review"
					rows={3}
					className="w-full resize-none rounded-2xl border border-[var(--stroke)] px-3 py-2 text-sm outline-none ring-[var(--primary-blue)]/30 transition focus:ring-4"
				/>
				{error ? <p className="mt-2 text-xs text-red-600">{error}</p> : null}
				<button
					type="submit"
					disabled={isSending}
					className="mt-3 w-full rounded-xl bg-[var(--secondary-purple)] px-3 py-2 text-sm font-semibold text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
				>
					{isSending ? "Sending..." : "Send"}
				</button>
			</form>
		</aside>
	);
};
