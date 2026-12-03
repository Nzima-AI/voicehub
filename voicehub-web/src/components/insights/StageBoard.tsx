import type { ReactNode } from 'react';

interface BoardColumn {
  title: string;
  cards: { id: string; content: ReactNode }[];
}

export default function StageBoard({ columns }: { columns: BoardColumn[] }) {
  return (
    <div className="vh-board">
      {columns.map(({ title, cards }, index) => (
        <section key={title} className="vh-board-column">
          <h2><i className={`vh-avatar-${index % 3}`} />{title}<span className="vh-count">{cards.length}</span></h2>
          {cards.map((card) => <article className="vh-surface" key={card.id}>{card.content}</article>)}
          {!cards.length && <p className="px-2 py-3 text-xs text-ink-muted">No records in this stage.</p>}
        </section>
      ))}
    </div>
  );
}
