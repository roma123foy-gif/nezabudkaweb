import { Apple, Brain, Eye, Footprints, Hand, Wind } from "lucide-react";
import type { Exercise } from "@/lib/types";

const ICONS = {
  eye: Eye,
  wind: Wind,
  apple: Apple,
  brain: Brain,
  hand: Hand,
  steps: Footprints,
} as const;

export function ExerciseIcon({
  icon,
  size = 32,
}: {
  icon: Exercise["icon"];
  size?: number;
}) {
  const Icon = ICONS[icon];
  return <Icon size={size} />;
}
