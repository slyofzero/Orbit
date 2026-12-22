"use client";
// v1's dashboard top row: the greeting (with your name, if Settings has one) and today's date, and the quote
// banner beside it.

import { useEffect, useState } from "react";
import { PageQuote } from "@/components/app/PageQuote";
import { Heading, Text } from "@/components/ui";
import { useQuery } from "@/lib/db/client";
import { formatLong, istHour, todayIST } from "@/lib/dates";

function greeting(hour: number) {
  if (hour < 5) return "Burning the midnight oil";
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

export function TopRow() {
  // Read the clock only in the browser, so the server and the first render agree.
  const [now, setNow] = useState<number | null>(null);
  const name = useQuery("settings.all").data?.name ?? "";

  useEffect(() => {
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(t);
  }, []);

  return (
    <div className="mb-3.5 grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-[22px] gap-y-3 max-[900px]:grid-cols-1">
      <div className="flex flex-wrap items-baseline gap-x-3.5">
        {now !== null && (
          <>
            <Heading level={2} className="text-[1.7rem]">
              {name ? `${greeting(istHour(now))}, ${name}` : greeting(istHour(now))}
            </Heading>
            <Text as="span" variant="muted" className="font-display text-[1.15rem] font-semibold">
              {formatLong(todayIST(now))}
            </Text>
          </>
        )}
      </div>
      <PageQuote />
    </div>
  );
}
