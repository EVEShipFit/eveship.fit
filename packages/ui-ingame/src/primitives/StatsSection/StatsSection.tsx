import { Children, Fragment, isValidElement, useId, useState, type ReactNode } from "react";

import { Icon } from "../Icon/Icon";
import styles from "./StatsSection.module.css";

export interface StatsSectionProps {
  title: string;
  summary?: ReactNode;
  /** A control in the header, before `summary`. */
  action?: ReactNode;
  /** How many `Stat`s go next to each other. */
  columns?: 1 | 2;
  children: ReactNode;
}

function flattenChildren(children: ReactNode): ReactNode[] {
  const result: ReactNode[] = [];
  Children.forEach(children, (child) => {
    if (child === null || child === undefined || typeof child === "boolean") return;
    if (isValidElement<{ children?: ReactNode }>(child) && child.type === Fragment) {
      result.push(...flattenChildren(child.props.children));
    } else {
      result.push(child);
    }
  });
  return result;
}

export function StatsSection({ title, summary, action, columns = 1, children }: StatsSectionProps) {
  const [open, setOpen] = useState(true);
  const bodyId = useId();
  const summaryId = useId();

  return (
    <section className={styles.section} aria-label={title} data-closed={!open || undefined}>
      <div className={styles.header}>
        <button
          type="button"
          className={styles.toggle}
          aria-expanded={open}
          aria-controls={bodyId}
          aria-describedby={summary === undefined ? undefined : summaryId}
          onClick={() => setOpen(!open)}
        >
          <Icon name="arrow-down" />
          <span className={styles.title}>{title}</span>
          <span className={styles.toggleHitArea} aria-hidden />
        </button>
        {action !== undefined && <div className={styles.action}>{action}</div>}
        {summary !== undefined && <span id={summaryId}>{summary}</span>}
      </div>
      <div id={bodyId} className={styles.body} inert={!open}>
        <div className={styles.content} data-columns={columns}>
          {columns === 2
            ? flattenChildren(children).map((child, index) => (
                <div key={isValidElement(child) && child.key !== null ? child.key : index} className={styles.cell}>
                  {child}
                </div>
              ))
            : children}
        </div>
      </div>
    </section>
  );
}
