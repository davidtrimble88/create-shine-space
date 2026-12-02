import { useState } from "react";
import { MessageSquare } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import { FEEDBACK_NOTICE_KEY } from "@/lib/feedbackNotice";

interface FeedbackNoticeProps {
  open: boolean;
  onComplete: (destination: "it-tickets" | "overview") => void;
}

export default function FeedbackNotice({ open, onComplete }: FeedbackNoticeProps) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const complete = async (destination: "it-tickets" | "overview") => {
    if (saving) return;
    setSaving(true);
    setError("");
    try {
      const { error: saveError } = await supabase.auth.updateUser({
        data: { [FEEDBACK_NOTICE_KEY]: true },
      });
      if (saveError) throw saveError;
      onComplete(destination);
    } catch {
      setError("We couldn’t save your choice. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open}>
      <DialogContent
        className="max-w-[calc(100%-2rem)] sm:max-w-lg [&>button]:hidden"
        onEscapeKeyDown={(event) => event.preventDefault()}
        onInteractOutside={(event) => event.preventDefault()}
      >
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-xl">
            <MessageSquare className="h-5 w-5 shrink-0 text-accent" />
            Help Us Improve
          </DialogTitle>
          <DialogDescription asChild>
            <div className="space-y-4 pt-3 text-base text-muted-foreground">
              <p>We’re working to make the site easier to use, and we’d like your feedback.</p>
              <p>Please use the ticket system to tell us what isn’t working, what feels confusing, and any ideas or suggestions you have to make it better. Your feedback helps us understand what needs attention and where we can improve.</p>
            </div>
          </DialogDescription>
        </DialogHeader>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <div className="mt-2 flex flex-col gap-3 sm:flex-row">
          <Button disabled={saving} onClick={() => complete("it-tickets")} className="sm:flex-1">
            Provide Feedback
          </Button>
          <Button variant="outline" disabled={saving} onClick={() => complete("overview")} className="sm:flex-1">
            Go to Dashboard
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}