import { Skeleton } from "@/components/skeleton";

export default function Loading() {
  return (
    <main className="mx-auto min-h-dvh w-full max-w-3xl space-y-5 px-4 py-6">
      <div className="flex items-center justify-between">
        <Skeleton className="h-9 w-36" />
        <Skeleton className="h-9 w-20" />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Skeleton className="h-24 rounded-2xl" />
        <Skeleton className="h-24 rounded-2xl" />
      </div>
      <Skeleton className="h-10 w-64 rounded-xl" />
      <Skeleton className="h-56 w-full rounded-2xl" />
    </main>
  );
}
