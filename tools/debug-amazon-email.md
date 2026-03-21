Save the raw email content to a local file, then run:

```powershell
node tools/debug-amazon-email.mjs path\to\email.txt
```

For HTML email source:

```powershell
node tools/debug-amazon-email.mjs path\to\email.html
```

The script runs the same Amazon parser used by `supabase/functions/gmail-import-message/index.ts`
and prints the parsed receipt JSON.

Practical workflow:

1. Open the email in Gmail.
2. Copy the visible body text into a `.txt` file, or save the HTML source into a `.html` file.
3. Run the script.
4. Inspect:
   - `totalAmount`
   - `currency`
   - `items`
5. Tweak `supabase/functions/_shared/provider-parsers.mjs` and rerun until it parses correctly.
