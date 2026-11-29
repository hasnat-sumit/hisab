"use client";

import { Plus } from "lucide-react";
import { useState } from "react";

import { ChallengeDialog } from "@/components/challenges/challenge-dialog";
import { Button } from "@/components/ui/button";

export function AddChallengeButton({
  categories,
  variant = "default",
}: {
  categories: string[];
  variant?: "default" | "outline";
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant={variant} className="font-semibold" onClick={() => setOpen(true)}>
        <Plus aria-hidden />
        New Challenge
      </Button>
      <ChallengeDialog open={open} onOpenChange={setOpen} mode="create" categories={categories} />
    </>
  );
}
