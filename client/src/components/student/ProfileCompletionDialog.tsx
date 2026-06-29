import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogFooter,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { useStudentProfile } from '@/hooks/useStudentProfile';
import { computeProfileCompletion } from '@/lib/profileCompletion';
import { Sparkles } from 'lucide-react';

// Shown once each time the student portal is opened (the first load), when the
// profile is incomplete. This component lives in StudentLayout, which stays
// mounted across in-portal navigation, so the reminder fires once on portal open
// and not again as the student moves between pages. Reloading / re-opening the
// portal is a fresh load and shows it again.
const ProfileCompletionDialog = () => {
  const navigate = useNavigate();
  const { profile, loading } = useStudentProfile();
  const [open, setOpen] = useState(false);
  // Guards against re-opening after the student dismisses it within this load.
  const hasShownRef = useRef(false);

  const completion = useMemo(() => computeProfileCompletion(profile), [profile]);

  useEffect(() => {
    if (loading || !profile) return;
    if (completion.isComplete) return;
    if (hasShownRef.current) return;

    hasShownRef.current = true;
    setOpen(true);
  }, [loading, profile, completion.isComplete]);

  const handleComplete = () => {
    setOpen(false);
    navigate('/student/profile');
  };

  // Top few missing items to surface in the dialog (keep it short).
  const topMissing = completion.missing.slice(0, 4);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <div className="mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-full bg-pregnancy101-light">
            <Sparkles className="h-6 w-6 text-pregnancy101-primary" />
          </div>
          <DialogTitle className="text-center text-xl">Complete your profile</DialogTitle>
          <DialogDescription className="text-center">
            A complete profile helps us personalise your pregnancy journey and tailor the right
            guidance for you. It only takes a minute!
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3 py-2">
          <div className="flex items-center justify-between text-sm font-medium text-gray-700">
            <span>Profile completed</span>
            <span className="text-pregnancy101-primary">{completion.percent}%</span>
          </div>
          <div
            className="h-3 w-full overflow-hidden rounded-full bg-gray-100"
            role="progressbar"
            aria-valuenow={completion.percent}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <div
              className="h-full rounded-full bg-pregnancy101-primary transition-all"
              style={{ width: `${completion.percent}%` }}
            />
          </div>

          {topMissing.length > 0 && (
            <div className="rounded-md bg-gray-50 p-3">
              <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-gray-500">
                Still missing
              </p>
              <ul className="list-inside list-disc text-sm text-gray-700">
                {topMissing.map((item) => (
                  <li key={item}>{item}</li>
                ))}
                {completion.missing.length > topMissing.length && (
                  <li className="list-none text-gray-500">
                    +{completion.missing.length - topMissing.length} more
                  </li>
                )}
              </ul>
            </div>
          )}
        </div>

        <DialogFooter className="flex-col gap-2 sm:flex-col">
          <Button
            onClick={handleComplete}
            className="w-full bg-[#eaa351] font-semibold text-white shadow-md hover:bg-[#d4943f]"
          >
            Complete my profile
          </Button>
          <Button variant="ghost" onClick={() => setOpen(false)} className="w-full text-gray-500">
            Maybe later
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default ProfileCompletionDialog;
