import { createFileRoute } from "@tanstack/react-router";
import { DictationApp } from "@/components/dictation-app";

export const Route = createFileRoute("/")({ component: DictationApp });
