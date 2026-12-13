'use client';

import { useEffect } from "react";

// Opens the folded card a link points at (#log-expense and the like) and brings it into view.
export default function OpenFromHash() {
    useEffect(() => {
        let timer: ReturnType<typeof setTimeout> | undefined;

        const open = () => {
            const id = window.location.hash.slice(1);
            if (!id) return;

            clearTimeout(timer);
            // A moment for a tab holding it to show first.
            timer = setTimeout(() => {
                const target = document.getElementById(id);
                if (!target) return;

                if (target instanceof HTMLDetailsElement) target.open = true;
                target.scrollIntoView({ block: "start" });
            }, 80);
        };

        open();
        window.addEventListener("hashchange", open);

        return () => {
            clearTimeout(timer);
            window.removeEventListener("hashchange", open);
        };
    }, []);

    return null;
}
