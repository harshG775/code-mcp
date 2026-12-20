import { useEffect, useRef, useSyncExternalStore } from "react";
import type { PendingApproval } from "./events";

const SOUND_KEY = "code-mcp:approval-sound";

// Alert settings are shared by the approval card and the bell, so changing one updates the other.
const prefListeners = new Set<() => void>();
const emitPrefs = () => {
    for (const listener of prefListeners) listener();
};
const subscribePrefs = (listener: () => void) => {
    prefListeners.add(listener);
    return () => {
        prefListeners.delete(listener);
    };
};

const getSoundOn = () => localStorage.getItem(SOUND_KEY) !== "off";

export const useSoundOn = () => useSyncExternalStore(subscribePrefs, getSoundOn, () => true);

export function setSoundOn(on: boolean) {
    localStorage.setItem(SOUND_KEY, on ? "on" : "off");
    emitPrefs();
}

/** Makes invisible characters (control, zero-width, bidi overrides) visible so they cannot disguise a command. */
export function showHidden(text: string): string {
    return text.replace(/[\p{Cc}\p{Cf}]/gu, (c) =>
        c === "\n" || c === "\t" ? c : `<U+${c.codePointAt(0)!.toString(16).toUpperCase().padStart(4, "0")}>`,
    );
}

/** A short two-note chime. Browsers only allow sound after the page has been clicked once. */
export function chime() {
    try {
        const audio = new AudioContext();
        const start = audio.currentTime;
        [660, 880].forEach((frequency, i) => {
            const osc = audio.createOscillator();
            const gain = audio.createGain();
            osc.frequency.value = frequency;
            gain.gain.setValueAtTime(0.0001, start + i * 0.16);
            gain.gain.exponentialRampToValueAtTime(0.12, start + i * 0.16 + 0.02);
            gain.gain.exponentialRampToValueAtTime(0.0001, start + i * 0.16 + 0.3);
            osc.connect(gain).connect(audio.destination);
            osc.start(start + i * 0.16);
            osc.stop(start + i * 0.16 + 0.3);
        });
        setTimeout(() => void audio.close(), 800);
    } catch {
        // No audio available; the card and tab title still show.
    }
}

export const notificationsSupported = () => typeof Notification !== "undefined";

type Permission = NotificationPermission | "unsupported";

export function useNotificationPermission() {
    const permission = useSyncExternalStore<Permission>(
        subscribePrefs,
        () => (notificationsSupported() ? Notification.permission : "unsupported"),
        () => "unsupported",
    );

    async function request() {
        if (!notificationsSupported()) return;
        await Notification.requestPermission();
        emitPrefs();
    }

    return { permission, request };
}

/**
 * Makes a new approval hard to miss when the tab is in the background: a tab title badge, a chime,
 * and (if allowed) a desktop notification that brings the tab back when clicked.
 */
export function useApprovalAlerts(pending: PendingApproval[], soundOn: boolean) {
    const seen = useRef(new Set<string>());
    const baseTitle = useRef<string | null>(null);

    useEffect(() => {
        const fresh = pending.filter((p) => !seen.current.has(p.id));
        for (const p of fresh) seen.current.add(p.id);
        if (fresh.length === 0) return;

        if (soundOn) chime();
        const away = document.visibilityState !== "visible" || !document.hasFocus();
        if (away && notificationsSupported() && Notification.permission === "granted") {
            const first = fresh[0];
            const note = new Notification("Claude wants to run a command", {
                body: first.command.replace(/\s+/g, " ").slice(0, 140),
                tag: first.id,
                requireInteraction: true,
            });
            note.onclick = () => {
                window.focus();
                note.close();
            };
        }
    }, [pending, soundOn]);

    useEffect(() => {
        if (pending.length === 0) {
            if (baseTitle.current !== null) document.title = baseTitle.current;
            baseTitle.current = null;
            return;
        }
        baseTitle.current ??= document.title;
        document.title = `(${pending.length}) Approve a command · code-mcp`;
    }, [pending.length]);
}
