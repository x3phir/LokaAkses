"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
  type UIEvent,
} from "react";
import { motion, useInView, useReducedMotion } from "motion/react";

export interface AnimatedListItemData<T = unknown> {
  id?: string | number;
  title: string;
  description?: string;
  meta?: ReactNode;
  badge?: ReactNode;
  data?: T;
}

export interface AnimatedListProps<T = unknown> {
  items: AnimatedListItemData<T>[];
  onItemSelect?: (item: AnimatedListItemData<T>, index: number) => void;
  animation?: "pop" | "slide" | "fade";
  theme?: "auto" | "light" | "dark";
  width?: number | string;
  maxHeight?: number | string;
  radius?: number;
  gap?: number;
  stagger?: number;
  fadeSize?: number;
  frame?: boolean;
  showGradients?: boolean;
  displayScrollbar?: boolean;
  selectOnHover?: boolean;
  enableArrowNavigation?: boolean;
  loop?: boolean;
  animateOnce?: boolean;
  initialSelectedIndex?: number;
  selectedIndex?: number;
  className?: string;
  itemClassName?: string;
  empty?: ReactNode;
}

interface AnimatedRowProps {
  children: ReactNode;
  index: number;
  stagger: number;
  animation: "pop" | "slide" | "fade";
  animateOnce: boolean;
  onMouseEnter?: () => void;
  onClick?: () => void;
}

function AnimatedRow({
  children,
  index,
  stagger,
  animation,
  animateOnce,
  onMouseEnter,
  onClick,
}: AnimatedRowProps) {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { amount: 0.2, once: animateOnce });
  const reduce = useReducedMotion();

  const hidden =
    reduce
      ? { opacity: 0 }
      : animation === "pop"
        ? { scale: 0.94, opacity: 0, y: 6 }
        : animation === "slide"
          ? { opacity: 0, y: 12 }
          : { opacity: 0 };

  const visible =
    reduce
      ? { opacity: 1 }
      : animation === "pop"
        ? { scale: 1, opacity: 1, y: 0 }
        : animation === "slide"
          ? { opacity: 1, y: 0 }
          : { opacity: 1 };

  const delay = reduce ? 0 : Math.min(index, 10) * stagger;

  return (
    <motion.div
      ref={ref}
      data-index={index}
      onMouseEnter={onMouseEnter}
      onClick={onClick}
      initial={hidden}
      animate={inView ? visible : hidden}
      transition={
        reduce
          ? { duration: 0.08 }
          : { duration: 0.22, delay, ease: [0.22, 1, 0.36, 1] }
      }
    >
      {children}
    </motion.div>
  );
}

/**
 * React Bits–style AnimatedList adapted to LokaAkses UI Stacks CSS tokens.
 * Keeps list rows minimalist (title + concise description + meta) and triggers
 * full detail inspection via `onItemSelect`.
 */
export default function AnimatedList<T = unknown>({
  items,
  onItemSelect,
  animation = "pop",
  theme = "auto",
  width = "100%",
  maxHeight = 440,
  radius = 14,
  gap = 8,
  stagger = 0.04,
  fadeSize = 48,
  frame = false,
  showGradients = true,
  displayScrollbar = true,
  selectOnHover = true,
  enableArrowNavigation = true,
  loop = false,
  animateOnce = true,
  initialSelectedIndex = -1,
  selectedIndex: controlledIndex,
  className = "",
  itemClassName = "",
  empty = null,
}: AnimatedListProps<T>) {
  const listRef = useRef<HTMLDivElement>(null);
  const [innerIndex, setInnerIndex] = useState(initialSelectedIndex);
  const [keyboardNav, setKeyboardNav] = useState(false);
  const [topGradientOpacity, setTopGradientOpacity] = useState(0);
  const [bottomGradientOpacity, setBottomGradientOpacity] = useState(1);

  const activeIndex = controlledIndex !== undefined ? controlledIndex : innerIndex;

  const updateScrollGradients = useCallback((el: HTMLDivElement | null) => {
    if (!el) return;
    const { scrollTop, scrollHeight, clientHeight } = el;
    setTopGradientOpacity(Math.min(scrollTop / 36, 1));
    const bottomDistance = scrollHeight - (scrollTop + clientHeight);
    setBottomGradientOpacity(scrollHeight <= clientHeight + 2 ? 0 : Math.min(bottomDistance / 36, 1));
  }, []);

  useEffect(() => {
    updateScrollGradients(listRef.current);
  }, [items.length, updateScrollGradients]);

  const handleScroll = useCallback(
    (e: UIEvent<HTMLDivElement>) => {
      updateScrollGradients(e.currentTarget);
    },
    [updateScrollGradients]
  );

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLDivElement>) => {
      if (!enableArrowNavigation || !items.length) return;
      if (e.key === "ArrowDown" || (e.key === "Tab" && !e.shiftKey)) {
        e.preventDefault();
        setKeyboardNav(true);
        setInnerIndex((prev) => {
          if (prev < 0) return 0;
          if (prev >= items.length - 1) return loop ? 0 : items.length - 1;
          return prev + 1;
        });
      } else if (e.key === "ArrowUp" || (e.key === "Tab" && e.shiftKey)) {
        e.preventDefault();
        setKeyboardNav(true);
        setInnerIndex((prev) => {
          if (prev <= 0) return loop ? items.length - 1 : 0;
          return prev - 1;
        });
      } else if (e.key === "Enter" && activeIndex >= 0 && activeIndex < items.length) {
        e.preventDefault();
        onItemSelect?.(items[activeIndex], activeIndex);
      }
    },
    [enableArrowNavigation, items, loop, activeIndex, onItemSelect]
  );

  useEffect(() => {
    if (!keyboardNav || activeIndex < 0 || !listRef.current) return;
    const container = listRef.current;
    const target = container.querySelector<HTMLElement>(`[data-index="${activeIndex}"]`);
    if (target) {
      const extraMargin = 40;
      const top = target.offsetTop;
      const bottom = top + target.offsetHeight;
      if (top < container.scrollTop + extraMargin) {
        container.scrollTo({ top: Math.max(0, top - extraMargin), behavior: "smooth" });
      } else if (bottom > container.scrollTop + container.clientHeight - extraMargin) {
        container.scrollTo({
          top: bottom - container.clientHeight + extraMargin,
          behavior: "smooth",
        });
      }
    }
    setKeyboardNav(false);
  }, [activeIndex, keyboardNav]);

  if (!items.length) {
    return <>{empty}</>;
  }

  const wrapperStyle: CSSProperties = {
    width: typeof width === "number" ? `${width}px` : width,
    maxWidth: "100%",
    borderRadius: frame ? `${radius + 4}px` : undefined,
  };

  const scrollStyle: CSSProperties = {
    maxHeight: typeof maxHeight === "number" ? `${maxHeight}px` : maxHeight,
    gap: `${gap}px`,
  };

  const fadeColor =
    theme === "dark"
      ? "#1a1a1a"
      : theme === "light"
        ? "#ffffff"
        : "var(--surface)";

  const frameClasses = frame
    ? "border border-[var(--border-soft)] bg-surface p-2 shadow-[var(--shadow-card)]"
    : "";

  const scrollbarClasses = displayScrollbar
    ? "[&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-[var(--track-strong)]"
    : "[scrollbar-width:none] [&::-webkit-scrollbar]:hidden";

  return (
    <div
      className={`relative overflow-hidden ${frameClasses} ${className}`}
      style={wrapperStyle}
      onKeyDown={handleKeyDown}
    >
      <div
        ref={listRef}
        onScroll={handleScroll}
        role="listbox"
        tabIndex={enableArrowNavigation ? 0 : undefined}
        className={`flex flex-col overflow-y-auto outline-none ${scrollbarClasses}`}
        style={scrollStyle}
      >
        {items.map((item, index) => {
          const isSelected = activeIndex === index;
          return (
            <AnimatedRow
              key={item.id ?? `${item.title}-${index}`}
              index={index}
              stagger={stagger}
              animation={animation}
              animateOnce={animateOnce}
              onMouseEnter={
                selectOnHover && controlledIndex === undefined
                  ? () => setInnerIndex(index)
                  : undefined
              }
              onClick={() => {
                if (controlledIndex === undefined) setInnerIndex(index);
                onItemSelect?.(item, index);
              }}
            >
              <button
                type="button"
                role="option"
                aria-selected={isSelected}
                style={{ borderRadius: `${radius}px` }}
                className={`group flex w-full items-center justify-between gap-3 border px-3.5 py-2.5 text-left transition-all duration-150 outline-none focus-visible:ring-2 focus-visible:ring-[var(--fg)]/30 ${
                  isSelected
                    ? "border-[var(--border-soft)] bg-raised shadow-[var(--shadow-btn-secondary)] dark:bg-[color-mix(in_srgb,var(--fg)_12%,var(--surface))]"
                    : "border-transparent bg-subtle/75 hover:border-[var(--border-soft)] hover:bg-subtle"
                } ${itemClassName}`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="truncate text-sm font-medium text-fg">{item.title}</span>
                    {item.badge && <span className="shrink-0">{item.badge}</span>}
                  </div>
                  {item.description && (
                    <p className="mt-0.5 truncate text-xs text-fg-muted">{item.description}</p>
                  )}
                </div>
                {item.meta && (
                  <div className="shrink-0 text-right text-xs font-medium text-fg-muted tabular-nums">
                    {item.meta}
                  </div>
                )}
              </button>
            </AnimatedRow>
          );
        })}
      </div>

      {showGradients && (
        <>
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 transition-opacity duration-200"
            style={{
              height: `${fadeSize}px`,
              opacity: topGradientOpacity,
              background: `linear-gradient(to bottom, ${fadeColor}, transparent)`,
            }}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 transition-opacity duration-200"
            style={{
              height: `${fadeSize}px`,
              opacity: bottomGradientOpacity,
              background: `linear-gradient(to top, ${fadeColor}, transparent)`,
            }}
          />
        </>
      )}
    </div>
  );
}
