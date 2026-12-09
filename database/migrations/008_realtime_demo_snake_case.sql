ALTER TABLE public."RealtimeDemo" RENAME TO realtime_demo;
ALTER TABLE public.realtime_demo RENAME COLUMN "createdAt" TO created_at;
