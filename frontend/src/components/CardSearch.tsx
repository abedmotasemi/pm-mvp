"use client";

import { useState, type FormEvent } from "react";
import { searchCards, type Task } from "@/lib/api";
import { useAction } from "@/lib/useAction";
import { TaskList } from "@/components/TaskList";
import { Button, ErrorText, inputClass, Panel } from "@/components/ui";

export const CardSearch = () => {
  const [text, setText] = useState("");
  const [results, setResults] = useState<Task[] | null>(null);
  const { isBusy, error, run } = useAction();

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    void run(async () => setResults(await searchCards(text)));
  };

  return (
    <search className="block space-y-4">
      <form onSubmit={handleSubmit} className="flex max-w-md gap-2">
        <input
          type="search"
          value={text}
          onChange={(event) => {
            setText(event.target.value);
            setResults(null);
          }}
          aria-label="Search all boards"
          placeholder="Search cards on all boards"
          minLength={2}
          maxLength={100}
          required
          className={inputClass}
        />
        <Button type="submit" disabled={isBusy}>
          Search
        </Button>
      </form>
      <ErrorText>{error}</ErrorText>
      {results ? (
        <Panel title={`Search results (${results.length})`}>
          {results.length > 0 ? (
            <TaskList tasks={results} />
          ) : (
            <p className="text-sm text-[var(--gray-text)]">No cards match.</p>
          )}
        </Panel>
      ) : null}
    </search>
  );
};
