"use client";

import type { BoardData } from "@/lib/kanban";
import { boardToCsv, workload } from "@/lib/report";
import { Button, Modal } from "@/components/ui";

type ReportDialogProps = { board: BoardData; onClose: () => void };

const download = (board: BoardData) => {
  // The byte order mark makes Excel read the file as UTF-8.
  const url = URL.createObjectURL(new Blob(["\ufeff", boardToCsv(board)], { type: "text/csv" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `${board.name.replace(/[^\p{L}\p{N}]+/gu, "-")}.csv`;
  link.click();
  URL.revokeObjectURL(url);
};

const Table = ({ headings, rows }: { headings: string[]; rows: (string | number)[][] }) => (
  <table className="w-full text-left text-sm">
    <thead className="text-xs text-[var(--gray-text)]">
      <tr>
        {headings.map((heading) => (
          <th key={heading} scope="col" className="py-2 font-semibold">
            {heading}
          </th>
        ))}
      </tr>
    </thead>
    <tbody className="divide-y divide-[var(--stroke)]">
      {rows.map(([name, ...values], index) => (
        <tr key={index}>
          <th scope="row" className="break-words py-2 font-medium">
            {name}
          </th>
          {values.map((value, column) => (
            <td key={column} className="py-2">
              {value}
            </td>
          ))}
        </tr>
      ))}
    </tbody>
  </table>
);

export const ReportDialog = ({ board, onClose }: ReportDialogProps) => (
  <Modal title="Report" onClose={onClose}>
    <div className="space-y-6">
      <Table
        headings={["Column", "Cards"]}
        rows={board.columns.map((column) => [column.title, column.cardIds.length])}
      />
      <Table
        headings={["Person", "Open", "Overdue", "Done"]}
        rows={workload(board).map((row) => [row.name, row.open, row.overdue, row.done])}
      />
      <Button onClick={() => download(board)}>Download cards as CSV</Button>
    </div>
  </Modal>
);
