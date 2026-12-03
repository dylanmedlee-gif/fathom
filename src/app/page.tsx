import { todayInfo } from "@/lib/day";
import { HomeClient } from "@/components/home/HomeClient";

export const dynamic = "force-dynamic";

export default function HomePage() {
  const t = todayInfo(new Date());
  return <HomeClient dayNumber={t.dayNumber} date={t.date} resetsAt={t.resetsAt} />;
}
