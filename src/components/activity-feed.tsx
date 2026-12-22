import {
    Ban,
    Check,
    ChevronRight,
    ChevronsDownUp,
    ChevronsUpDown,
    Clock,
    Loader2,
    Pause,
    Play,
    Search,
    X,
} from "lucide-react";
import { Button } from "#/components/ui/button";
import { Input } from "#/components/ui/input";
import { usePendingApprovals } from "#/packages/workspace/approvals-store";
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "#/components/ui/select";
import { cn } from "cn";
import { getActivity } from "#/packages/workspace/activity.functions";
import {
    dayLabel,
    groupCalls,
    groupHealth,
    summarize,
    TOOL_TITLES,
    type CallGroup,
} from "#/packages/workspace/activity-groups";
import type { ToolCallEvent } from "#/packages/workspace/events";
import { pollWhileNotLive, subscribeLive } from "#/packages/workspace/live-client";

const MAX_ROWS = 1000;
const DAY_MS = 24 * 60 * 60_000;

const formatTime = (ms: number) => new Date(ms).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });

const formatDuration = (ms: number | null) =>
    ms === null ? "" : ms < 1000 ? `${ms} ms` : `${(ms / 1000).toFixed(ms < 10_000 ? 1 : 0)} s`;

type FilterItem = { value: string; label: string };

function Filter({
    label,
    value,
    onChange,
    items,
}: {
    label: string;
    value: string;
    onChange: (value: string) => void;
    items: FilterItem[];
}) {
    return (
        <Select items={items} value={value} onValueChange={(next) => next && onChange(next)}>
            <SelectTrigger className="w-44" aria-label={label}>
                <SelectValue />
            </SelectTrigger>
            <SelectContent>
                {items.map((item) => (
                    <SelectItem key={item.value} value={item.value}>
                        {item.label}
                    </SelectItem>
                ))}
            </SelectContent>
        </Select>
    );
}

/** The colored dot on the timeline: red if anything failed, amber while running, green when all went well. */
function dotClass(calls: ToolCallEvent[]) {
    const { failed, running, denied } = groupHealth(calls);
    if (failed > 0) return "bg-destructive";
    if (running > 0) return "animate-pulse bg-amber-500";
    if (denied > 0) return "bg-muted-foreground";
    return "bg-emerald-500";
}

function callDot(call: ToolCallEvent) {
    return dotClass([call]);
}

const PREVIEW_LINES = 3;

/** One tool call: a command-style box for what it targeted, and a result strip underneath. */
function CallBlock({ call, waiting }: { call: ToolCallEvent; waiting: boolean }) {
    const [expanded, setExpanded] = useState(false);
    const isBash = call.tool === "bash";
    const lines = call.target.split("\n");
    const hidden = Math.max(0, lines.length - PREVIEW_LINES);
    const visible = expanded || hidden === 0 ? call.target : lines.slice(0, PREVIEW_LINES).join("\n");

    return (
        <li className="relative space-y-2 pl-5">
            <span className={cn("absolute top-1.5 -left-[4.5px] size-2 rounded-full", callDot(call))} />
            <div className="flex items-baseline justify-between gap-4">
                <p className="text-sm font-semibold">{TOOL_TITLES[call.tool] ?? call.tool}</p>
                <p className="shrink-0 text-xs whitespace-nowrap text-muted-foreground tabular-nums">
                    {formatTime(call.startedAt)}
                </p>
            </div>

            <div className="overflow-hidden rounded-lg border bg-card">
                {call.target && (
                    <div className="bg-muted/60 px-3 py-2.5">
                        <pre className="overflow-x-auto font-mono text-xs break-all whitespace-pre-wrap">
                            {isBash && <span className="text-muted-foreground select-none">$ </span>}
                            {visible}
                        </pre>
                        {hidden > 0 && (
                            <button
                                type="button"
                                onClick={() => setExpanded((open) => !open)}
                                className="mt-2 flex w-full items-center gap-3 text-xs text-muted-foreground outline-none hover:text-foreground focus-visible:text-foreground"
                            >
                                <span>
                                    {expanded ? "Show less" : `${hidden} more ${hidden === 1 ? "line" : "lines"}`}
                                </span>
                                <span className="h-px flex-1 bg-border" />
                            </button>
                        )}
                    </div>
                )}
                <div className="flex items-center gap-2 border-t px-3 py-2 text-xs">
                    {call.status === "running" && waiting && (
                        <>
                            <Clock className="size-3.5 text-amber-600" />
                            <span className="font-medium text-amber-700 dark:text-amber-500">
                                Waiting for your approval
                            </span>
                        </>
                    )}
                    {call.status === "running" && !waiting && (
                        <>
                            <Loader2 className="size-3.5 animate-spin text-muted-foreground" />
                            <span className="text-muted-foreground">Running</span>
                        </>
                    )}
                    {call.status === "ok" && (
                        <>
                            <Check className="size-3.5 text-emerald-600" />
                            <span className="text-muted-foreground">Done in {formatDuration(call.durationMs)}</span>
                        </>
                    )}
                    {call.status === "denied" && (
                        <>
                            <Ban className="size-3.5 text-muted-foreground" />
                            <span className="text-muted-foreground">Denied by you</span>
                        </>
                    )}
                    {call.status === "error" && (
                        <>
                            <X className="mt-0.5 size-3.5 shrink-0 self-start text-destructive" />
                            <span className="min-w-0 break-words text-destructive">{call.error ?? "Failed"}</span>
                        </>
                    )}
                </div>
            </div>
        </li>
    );
}

function GroupEntry({
    group,
    showProject,
    open,
    onToggle,
    waitingIds,
}: {
    group: CallGroup;
    showProject: boolean;
    open: boolean;
    onToggle: () => void;
    waitingIds: Set<string>;
}) {
    const { failed, denied } = groupHealth(group.calls);
    const waiting = group.calls.filter((call) => waitingIds.has(call.id)).length;
    const newest = group.calls.at(-1)!;
    const where = [showProject ? (group.workspaceName ?? "No project open") : null, group.clientName]
        .filter(Boolean)
        .join(" · ");

    return (
        <li className="relative pl-7">
            <span className={cn("absolute top-2 -left-[5.5px] size-2.5 rounded-full", dotClass(group.calls))} />
            <button
                type="button"
                aria-expanded={open}
                onClick={onToggle}
                className="flex w-full items-start justify-between gap-4 rounded-md py-1 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
            >
                <span className="min-w-0 space-y-0.5">
                    <span className="flex items-center gap-1.5 text-sm font-medium">
                        {summarize(group.calls)}
                        {waiting > 0 && (
                            <span className="font-medium text-amber-700 dark:text-amber-500">
                                · needs your approval
                            </span>
                        )}
                        {failed > 0 && <span className="font-normal text-destructive">· {failed} failed</span>}
                        {denied > 0 && <span className="font-normal text-muted-foreground">· {denied} denied</span>}
                        <ChevronRight
                            className={cn(
                                "size-4 shrink-0 text-muted-foreground transition-transform",
                                open && "rotate-90",
                            )}
                        />
                    </span>
                    <span className="block truncate text-xs text-muted-foreground">{where}</span>
                </span>
                <span
                    className="shrink-0 pt-0.5 text-xs whitespace-nowrap text-muted-foreground tabular-nums"
                    title={new Date(newest.startedAt).toLocaleString()}
                >
                    {formatTime(newest.startedAt)}
                </span>
            </button>
            {open && (
                <ol className="mt-3 mb-2 ml-1 space-y-4 border-l">
                    {group.calls.map((call) => (
                        <CallBlock key={call.id} call={call} waiting={waitingIds.has(call.id)} />
                    ))}
                </ol>
            )}
        </li>
    );
}

type Props = {
    initial: ToolCallEvent[];
    /** Offer a project filter over these workspaces. Omit it when the feed is already for one project. */
    workspaces?: { id: string; name: string }[];
    /** Show this project only. */
    workspaceId?: string;
};

const RANGES: FilterItem[] = [
    { value: "all", label: "All time" },
    { value: "1h", label: "Last hour" },
    { value: "24h", label: "Last 24 hours" },
    { value: "7d", label: "Last 7 days" },
];
const RANGE_MS: Record<string, number> = { "1h": 60 * 60_000, "24h": DAY_MS, "7d": 7 * DAY_MS };

const ORDERS: FilterItem[] = [
    { value: "newest", label: "Newest first" },
    { value: "oldest", label: "Oldest first" },
];

/** Adds calls to the list, replacing any with the same id, newest first. */
function merge(current: ToolCallEvent[], incoming: ToolCallEvent[]) {
    const ids = new Set(incoming.map((call) => call.id));
    return [...incoming, ...current.filter((row) => !ids.has(row.id))]
        .sort((a, b) => b.startedAt - a.startedAt)
        .slice(0, MAX_ROWS);
}

function matches(call: ToolCallEvent, query: string) {
    const text = [TOOL_TITLES[call.tool], call.tool, call.target, call.error, call.clientName, call.workspaceName]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
    return query
        .toLowerCase()
        .split(/\s+/)
        .filter(Boolean)
        .every((word) => text.includes(word));
}

export function ActivityFeed({ initial, workspaces, workspaceId }: Props) {
    const [rows, setRows] = useState(initial);
    const [project, setProject] = useState("all");
    const [tool, setTool] = useState("all");
    const [status, setStatus] = useState("all");
    const [range, setRange] = useState("all");
    const [order, setOrder] = useState("newest");
    const [query, setQuery] = useState("");
    const [override, setOverride] = useState<Record<string, boolean>>({});
    const [now, setNow] = useState(() => Date.now());
    const [paused, setPaused] = useState(false);
    const [held, setHeld] = useState<ToolCallEvent[]>([]);
    const pausedRef = useRef(false);
    const opened = useRef(false);
    const searchRef = useRef<HTMLInputElement>(null);
    const pending = usePendingApprovals();

    useEffect(() => setRows(initial), [initial]);

    useEffect(() => {
        pausedRef.current = paused;
    }, [paused]);

    useEffect(() => {
        const tick = setInterval(() => setNow(Date.now()), 30_000);
        return () => clearInterval(tick);
    }, []);

    // "/" jumps to the search box, like on most dashboards.
    useEffect(() => {
        function onKey(event: KeyboardEvent) {
            const target = event.target as HTMLElement | null;
            const typing = target?.closest("input, textarea, select, [contenteditable]");
            if (event.key === "/" && !typing && !event.metaKey && !event.ctrlKey) {
                event.preventDefault();
                searchRef.current?.focus();
            }
        }
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, []);

    useEffect(() => {
        const refresh = () => {
            if (pausedRef.current) return;
            void getActivity({ data: { workspaceId } }).then(setRows, () => undefined);
        };
        const stopPolling = pollWhileNotLive(refresh, 4_000);
        const stop = subscribeLive(
            (event) => {
                if (event.type !== "tool_call") return;
                const call = event.call;
                if (workspaceId && call.workspaceId !== workspaceId) return;
                if (pausedRef.current) setHeld((current) => merge(current, [call]));
                else setRows((current) => merge(current, [call]));
            },
            () => {
                // After a dropped connection, reload what may have been missed.
                if (opened.current) refresh();
                opened.current = true;
            },
        );
        return () => {
            stop();
            stopPolling();
        };
    }, [workspaceId]);

    function resume() {
        setRows((current) => merge(current, held));
        setHeld([]);
        setPaused(false);
    }

    const summary = useMemo(() => {
        const recent = rows.filter((row) => now - row.startedAt < DAY_MS);
        return {
            calls: recent.length,
            failed: recent.filter((row) => row.status === "error").length,
            running: rows.filter((row) => row.status === "running").length,
        };
    }, [rows, now]);

    // A running shell command that matches a pending approval card is waiting on the owner, not running.
    const waitingIds = useMemo(() => {
        const ids = new Set<string>();
        for (const row of rows) {
            if (row.status !== "running" || row.tool !== "bash") continue;
            if (pending.some((p) => p.command === row.target || p.command.startsWith(row.target))) ids.add(row.id);
        }
        return ids;
    }, [rows, pending]);

    const toolNames = useMemo(() => [...new Set(rows.map((row) => row.tool))].sort(), [rows]);
    const cutoff = range === "all" ? 0 : now - RANGE_MS[range];
    const shown = rows.filter(
        (row) =>
            (project === "all" || (project === "none" ? row.workspaceId === null : row.workspaceId === project)) &&
            (tool === "all" || row.tool === tool) &&
            (status === "all" || row.status === status) &&
            row.startedAt >= cutoff &&
            matches(row, query),
    );
    const groups = useMemo(() => {
        const grouped = groupCalls(shown);
        return order === "oldest" ? grouped.reverse() : grouped;
    }, [shown, order]);

    const isOpen = (group: CallGroup) => override[group.key] ?? groupHealth(group.calls).running > 0;
    const anyClosed = groups.some((group) => !isOpen(group));
    const filtered = project !== "all" || tool !== "all" || status !== "all" || range !== "all" || query.trim() !== "";

    function clearFilters() {
        setProject("all");
        setTool("all");
        setStatus("all");
        setRange("all");
        setQuery("");
    }

    const projectItems: FilterItem[] = [
        { value: "all", label: "All projects" },
        ...(workspaces ?? []).map((w) => ({ value: w.id, label: w.name })),
        { value: "none", label: "No project open" },
    ];

    return (
        <div className="space-y-6">
            <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                    <div className="relative min-w-48 flex-1">
                        <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
                        <Input
                            ref={searchRef}
                            value={query}
                            onChange={(event) => setQuery(event.target.value)}
                            placeholder="Search commands, files, errors (press /)"
                            aria-label="Search activity"
                            className="pr-8 pl-8"
                        />
                        {query && (
                            <button
                                type="button"
                                aria-label="Clear search"
                                onClick={() => setQuery("")}
                                className="absolute top-1/2 right-2 -translate-y-1/2 rounded-sm p-0.5 text-muted-foreground hover:text-foreground"
                            >
                                <X className="size-4" />
                            </button>
                        )}
                    </div>
                    <Button
                        type="button"
                        variant={paused ? "default" : "outline"}
                        onClick={() => (paused ? resume() : setPaused(true))}
                        aria-pressed={paused}
                    >
                        {paused ? <Play /> : <Pause />}
                        {paused ? (held.length > 0 ? `Resume · ${held.length} new` : "Resume") : "Pause live"}
                    </Button>
                    <Button
                        type="button"
                        variant="outline"
                        disabled={groups.length === 0}
                        onClick={() => setOverride(Object.fromEntries(groups.map((g) => [g.key, anyClosed])))}
                    >
                        {anyClosed ? <ChevronsUpDown /> : <ChevronsDownUp />}
                        {anyClosed ? "Expand all" : "Collapse all"}
                    </Button>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    {!workspaceId && (
                        <Filter label="Project" value={project} onChange={setProject} items={projectItems} />
                    )}
                    <Filter
                        label="Tool"
                        value={tool}
                        onChange={setTool}
                        items={[
                            { value: "all", label: "All tools" },
                            ...toolNames.map((t) => ({ value: t, label: TOOL_TITLES[t] ?? t })),
                        ]}
                    />
                    <Filter
                        label="Status"
                        value={status}
                        onChange={setStatus}
                        items={[
                            { value: "all", label: "Any status" },
                            { value: "running", label: "Running" },
                            { value: "ok", label: "Done" },
                            { value: "error", label: "Failed" },
                            { value: "denied", label: "Denied" },
                        ]}
                    />
                    <Filter label="Time range" value={range} onChange={setRange} items={RANGES} />
                    <Filter label="Order" value={order} onChange={setOrder} items={ORDERS} />
                    {filtered && (
                        <Button type="button" variant="ghost" size="sm" onClick={clearFilters}>
                            Clear filters
                        </Button>
                    )}
                    <p className="ml-auto text-xs text-muted-foreground" aria-live="polite">
                        {summary.calls} {summary.calls === 1 ? "call" : "calls"} in the last 24 hours
                        {summary.failed > 0 && <span className="text-destructive"> · {summary.failed} failed</span>}
                        {summary.running > 0 && ` · ${summary.running} running`}
                    </p>
                </div>
            </div>

            {groups.length === 0 ? (
                <div className="rounded-xl border border-dashed px-6 py-12 text-center">
                    <p className="font-medium">
                        {rows.length === 0 ? "No tool calls yet" : "Nothing matches these filters"}
                    </p>
                    <p className="mx-auto max-w-sm text-sm text-muted-foreground">
                        {rows.length === 0
                            ? "When Claude reads, edits or runs something, it shows up here as it happens. Ask Claude to look at a file to try it."
                            : "Try a different search, or clear the filters to see everything."}
                    </p>
                    {rows.length > 0 && filtered && (
                        <Button type="button" variant="outline" className="mt-4" onClick={clearFilters}>
                            Clear filters
                        </Button>
                    )}
                </div>
            ) : (
                <ol className="ml-1 space-y-5 border-l">
                    {groups.map((group, index) => {
                        const newest = group.calls.at(-1)!;
                        const label = dayLabel(newest.startedAt, now);
                        const previous = groups[index - 1];
                        const showDay = !previous || dayLabel(previous.calls.at(-1)!.startedAt, now) !== label;
                        const defaultOpen = groupHealth(group.calls).running > 0;

                        return (
                            <Fragment key={group.key}>
                                {showDay && (
                                    <li className="relative -ml-1 pl-7 text-xs font-medium text-muted-foreground">
                                        {label}
                                    </li>
                                )}
                                <GroupEntry
                                    group={group}
                                    showProject={!workspaceId}
                                    open={isOpen(group)}
                                    waitingIds={waitingIds}
                                    onToggle={() =>
                                        setOverride((current) => ({
                                            ...current,
                                            [group.key]: !(current[group.key] ?? defaultOpen),
                                        }))
                                    }
                                />
                            </Fragment>
                        );
                    })}
                </ol>
            )}
        </div>
    );
}
