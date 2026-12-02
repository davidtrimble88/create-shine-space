import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { Loader2 } from "lucide-react";
import { formatPST } from "@/lib/formatDate";
import { BOOKING_NOTE_MAX_LENGTH, bookingNoteProblem } from "@/lib/bookingNotes";

interface Props {
  bookingId: string;
  /** Called after a note is saved, so a parent list can refresh its note counts. */
  onAdded?: () => void;
}

/**
 * Running staff notes on one registration (call attempts, follow-ups).
 * Notes are added one at a time and are never edited or deleted.
 */
const BookingNotes = ({ bookingId, onAdded }: Props) => {
  const { user } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [text, setText] = useState("");

  const { data: notes = [], isLoading, error } = useQuery({
    queryKey: ["booking-notes", bookingId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("booking_notes")
        .select("id, body, author_name, created_at")
        .eq("booking_id", bookingId)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });

  const addNote = useMutation({
    mutationFn: async (body: string) => {
      if (!user) throw new Error("Please sign in again.");
      const { data: emp } = await supabase
        .from("employees")
        .select("full_name")
        .eq("user_id", user.id)
        .limit(1)
        .maybeSingle();
      const { error } = await supabase.from("booking_notes").insert({
        booking_id: bookingId,
        body,
        author_id: user.id,
        author_name: emp?.full_name ?? user.email ?? null,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      setText("");
      queryClient.invalidateQueries({ queryKey: ["booking-notes", bookingId] });
      onAdded?.();
    },
    onError: (e: unknown) => {
      toast({
        title: "Note NOT saved",
        description: e instanceof Error ? e.message : "Please try again.",
        variant: "destructive",
      });
    },
  });

  const submit = () => {
    const problem = bookingNoteProblem(text);
    if (problem) {
      toast({ title: "Can't add note", description: problem, variant: "destructive" });
      return;
    }
    addNote.mutate(text.trim());
  };

  return (
    <div className="space-y-3">
      <div>
        <Textarea
          aria-label="New note"
          value={text}
          onChange={e => setText(e.target.value)}
          maxLength={BOOKING_NOTE_MAX_LENGTH}
          placeholder="Called and left a voicemail, emailed a reminder, etc."
          rows={3}
        />
        <div className="mt-2 flex justify-end">
          <Button size="sm" onClick={submit} disabled={addNote.isPending || !text.trim()}>
            {addNote.isPending && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
            Add Note
          </Button>
        </div>
      </div>

      <div className="max-h-72 overflow-y-auto space-y-2">
        {isLoading ? (
          <p className="text-sm text-muted-foreground">Loading notes…</p>
        ) : error ? (
          <p className="text-sm text-destructive">Could not load notes. Close and reopen to try again.</p>
        ) : notes.length === 0 ? (
          <p className="text-sm text-muted-foreground">No notes yet.</p>
        ) : notes.map(n => (
          <div key={n.id} className="rounded-lg border border-border bg-secondary/30 p-3">
            <div className="text-xs text-muted-foreground mb-1">
              {formatPST(n.created_at)} · {n.author_name || "Staff"}
            </div>
            <p className="text-sm text-foreground whitespace-pre-wrap break-words">{n.body}</p>
          </div>
        ))}
      </div>
    </div>
  );
};

export default BookingNotes;
