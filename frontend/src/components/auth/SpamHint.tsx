import React from 'react';
import { Inbox } from 'lucide-react';

/** Shown after a code was e-mailed: new senders often land in Spam, so tell people where to look. */
export const SpamHint: React.FC = () => (
  <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs leading-relaxed text-amber-700 dark:text-amber-300 flex items-start space-x-2">
    <Inbox className="w-4 h-4 shrink-0 mt-0.5" />
    <span>
      <b>No e-mail yet?</b> Wait a minute, then check your <b>Spam / Junk</b> folder. If it is there, tap <b>Not spam</b>.
      <br />
      মেইল না এলে <b>Spam</b> ফোল্ডার দেখুন।
    </span>
  </div>
);
