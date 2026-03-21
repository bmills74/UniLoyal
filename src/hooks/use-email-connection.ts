import { useCallback, useEffect, useState } from "react";

import { emailService } from "@/src/services/email-service";
import { EmailCandidate, EmailConnection, EmailConnectionSummary } from "@/src/types/email";

export function useEmailConnection() {
  const [gmailConnection, setGmailConnection] = useState<EmailConnection | null>(null);
  const [candidates, setCandidates] = useState<EmailCandidate[]>([]);
  const [summary, setSummary] = useState<EmailConnectionSummary>({
    pendingReview: 0,
    ignored: 0,
    imported: 0,
    latestRun: null,
  });
  const [loading, setLoading] = useState(true);
  const [connecting, setConnecting] = useState(false);
  const [disconnecting, setDisconnecting] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [importingCandidateId, setImportingCandidateId] = useState<string | null>(null);
  const [ignoringCandidateId, setIgnoringCandidateId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const [status, emailCandidates] = await Promise.all([
        emailService.getGmailConnectionStatus(),
        emailService.listEmailCandidates(),
      ]);
      setGmailConnection(status.connection);
      setSummary(status.summary);
      setCandidates(emailCandidates);
    } catch (loadError) {
      setError(
        loadError instanceof Error ? loadError.message : "Unable to load email connection status.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  async function connectGmail() {
    setConnecting(true);
    setError(null);

    try {
      await emailService.startGmailOAuth();
    } catch (connectError) {
      setError(
        connectError instanceof Error ? connectError.message : "Unable to start Gmail connection.",
      );
    } finally {
      setConnecting(false);
    }
  }

  async function disconnectGmail() {
    setDisconnecting(true);
    setError(null);

    try {
      await emailService.disconnectGmail();
      setGmailConnection(null);
      setCandidates([]);
      setSummary({
        pendingReview: 0,
        ignored: 0,
        imported: 0,
        latestRun: null,
      });
    } catch (disconnectError) {
      setError(
        disconnectError instanceof Error ? disconnectError.message : "Unable to disconnect Gmail.",
      );
    } finally {
      setDisconnecting(false);
    }
  }

  async function syncGmail() {
    setSyncing(true);
    setError(null);

    try {
      await emailService.syncGmail();
      await reload();
    } catch (syncError) {
      setError(
        syncError instanceof Error ? syncError.message : "Unable to sync Gmail.",
      );
    } finally {
      setSyncing(false);
    }
  }

  async function importCandidate(emailMessageId: string) {
    setImportingCandidateId(emailMessageId);
    setError(null);

    try {
      await emailService.importEmailCandidate(emailMessageId);
      await reload();
    } catch (importError) {
      setError(importError instanceof Error ? importError.message : "Unable to import email candidate.");
    } finally {
      setImportingCandidateId(null);
    }
  }

  async function ignoreCandidate(emailMessageId: string) {
    setIgnoringCandidateId(emailMessageId);
    setError(null);

    try {
      await emailService.ignoreEmailCandidate(emailMessageId);
      await reload();
    } catch (ignoreError) {
      setError(ignoreError instanceof Error ? ignoreError.message : "Unable to ignore email candidate.");
    } finally {
      setIgnoringCandidateId(null);
    }
  }

  return {
    gmailConnection,
    candidates,
    summary,
    loading,
    connecting,
    disconnecting,
    syncing,
    importingCandidateId,
    ignoringCandidateId,
    error,
    reload,
    connectGmail,
    disconnectGmail,
    syncGmail,
    importCandidate,
    ignoreCandidate,
  };
}
