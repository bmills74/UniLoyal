import { Link, useLocalSearchParams } from "expo-router";
import { useEffect } from "react";
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from "react-native";

import { ScreenContainer } from "@/src/components/screen-container";
import { useAuth } from "@/src/hooks/use-auth";
import { useEmailConnection } from "@/src/hooks/use-email-connection";

function formatLastSynced(value: string | null) {
  if (!value) {
    return "Not synced yet";
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return new Intl.DateTimeFormat("en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

function formatRunStarted(value: string | null) {
  if (!value) {
    return "No sync run yet";
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return new Intl.DateTimeFormat("en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

function formatCandidateDate(value: string | null) {
  if (!value) {
    return "Unknown date";
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return new Intl.DateTimeFormat("en-GB", {
    dateStyle: "medium",
  }).format(date);
}

export default function AccountScreen() {
  const { gmail } = useLocalSearchParams<{ gmail?: "connected" | "error" }>();
  const { user, signOut } = useAuth();
  const {
    gmailConnection,
    summary,
    loading,
    connecting,
    disconnecting,
    syncing,
    candidates,
    importingCandidateId,
    ignoringCandidateId,
    error,
    reload,
    connectGmail,
    disconnectGmail,
    syncGmail,
    importCandidate,
    ignoreCandidate,
  } = useEmailConnection();
  const amazonCandidates = candidates.filter(
    (candidate) => candidate.sourceHint === "amazon" && candidate.importStatus !== "ignored",
  );
  const visiblePendingCandidates = candidates.filter(
    (candidate) => candidate.importStatus !== "ignored",
  );

  useEffect(() => {
    if (gmail === "connected") {
      void reload();
    }
  }, [gmail, reload]);

  return (
    <ScreenContainer scrollable>
      <View style={styles.card}>
        <Text style={styles.eyebrow}>Account</Text>
        <Text style={styles.email}>{user?.email ?? "Unknown user"}</Text>
        <Text style={styles.copy}>Receipts are private and scoped to your account.</Text>
        <TouchableOpacity style={styles.button} onPress={() => void signOut()}>
          <Text style={styles.buttonText}>Sign Out</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.card}>
        <Text style={styles.eyebrow}>Email Import</Text>
        <Text style={styles.email}>Gmail</Text>
        <Text style={styles.copy}>
          Connect Gmail to import supported merchant order emails into your receipts.
        </Text>
        {gmail === "connected" ? (
          <Text style={styles.successText}>Gmail connected successfully.</Text>
        ) : null}
        {gmail === "error" ? (
          <Text style={styles.errorText}>Gmail connection did not complete.</Text>
        ) : null}
        {loading ? (
          <View style={styles.loadingRow}>
            <ActivityIndicator size="small" color="#0f766e" />
            <Text style={styles.statusText}>Loading Gmail status...</Text>
          </View>
        ) : gmailConnection ? (
          <View style={styles.connectionCard}>
            <Text style={styles.connectionTitle}>{gmailConnection.emailAddress ?? "Gmail connected"}</Text>
            <Text style={styles.connectionMeta}>Status: {gmailConnection.status}</Text>
            <Text style={styles.connectionMeta}>
              Last synced: {formatLastSynced(gmailConnection.lastSyncedAt)}
            </Text>
          </View>
        ) : (
          <Text style={styles.statusText}>No Gmail account connected yet.</Text>
        )}
        {gmailConnection ? (
          <View style={styles.connectionCard}>
            <Text style={styles.connectionTitle}>Receipt email candidates</Text>
            <Text style={styles.connectionMeta}>
              Pending review: {summary.pendingReview}
            </Text>
            <Text style={styles.connectionMeta}>Ignored: {summary.ignored}</Text>
            <Text style={styles.connectionMeta}>Imported: {summary.imported}</Text>
            <Text style={styles.connectionMeta}>
              Latest sync: {formatRunStarted(summary.latestRun?.startedAt ?? null)}
            </Text>
            {summary.latestRun ? (
              <Text style={styles.connectionMeta}>
                Found {summary.latestRun.emailsFound}, matched {summary.latestRun.emailsMatched}
              </Text>
            ) : null}
          </View>
        ) : null}
        {gmailConnection && amazonCandidates.length > 0 ? (
          <View style={styles.connectionCard}>
            <Text style={styles.connectionTitle}>Supported merchant candidates</Text>
            <Text style={styles.connectionMeta}>
              Current supported merchant email: Amazon ordered emails.
            </Text>
            <View style={styles.candidatesList}>
              {amazonCandidates.slice(0, 6).map((candidate) => (
                <View key={candidate.id} style={styles.candidateCard}>
                  <Text style={styles.candidateTitle}>{candidate.subject ?? "Amazon order"}</Text>
                  <Text style={styles.connectionMeta}>{formatCandidateDate(candidate.receivedAt)}</Text>
                  {candidate.snippet ? (
                    <Text style={styles.candidateSnippet} numberOfLines={3}>
                      {candidate.snippet}
                    </Text>
                  ) : null}
                  {candidate.importError ? (
                    <Text style={styles.errorText}>{candidate.importError}</Text>
                  ) : null}
                  <View style={styles.candidateActions}>
                    {candidate.importedReceiptId ? (
                      <Link href={`/receipt/${candidate.importedReceiptId}`} style={styles.inlineLink}>
                        View receipt
                      </Link>
                    ) : (
                      <TouchableOpacity
                        disabled={importingCandidateId === candidate.id || Boolean(ignoringCandidateId)}
                        onPress={() => void importCandidate(candidate.id)}
                      >
                        <Text style={styles.inlineLink}>
                          {importingCandidateId === candidate.id ? "Importing..." : "Import"}
                        </Text>
                      </TouchableOpacity>
                    )}
                    <TouchableOpacity
                      disabled={
                        Boolean(importingCandidateId) || ignoringCandidateId === candidate.id || Boolean(candidate.importedReceiptId)
                      }
                      onPress={() => void ignoreCandidate(candidate.id)}
                    >
                      <Text style={styles.destructiveLink}>
                        {ignoringCandidateId === candidate.id ? "Ignoring..." : "Ignore"}
                      </Text>
                    </TouchableOpacity>
                  </View>
                </View>
              ))}
            </View>
          </View>
        ) : null}
        {gmailConnection && amazonCandidates.length === 0 && visiblePendingCandidates.length > 0 ? (
          <View style={styles.connectionCard}>
            <Text style={styles.connectionTitle}>Pending candidates</Text>
            <Text style={styles.connectionMeta}>
              No supported merchant-tagged emails are in the current loaded set yet. These are the newest pending candidates.
            </Text>
            <View style={styles.candidatesList}>
              {visiblePendingCandidates.slice(0, 6).map((candidate) => (
                <View key={candidate.id} style={styles.candidateCard}>
                  <Text style={styles.candidateTitle}>{candidate.subject ?? "Email candidate"}</Text>
                  <Text style={styles.connectionMeta}>
                    {formatCandidateDate(candidate.receivedAt)}
                    {candidate.sourceHint ? ` · ${candidate.sourceHint}` : ""}
                  </Text>
                  {candidate.snippet ? (
                    <Text style={styles.candidateSnippet} numberOfLines={3}>
                      {candidate.snippet}
                    </Text>
                  ) : null}
                </View>
              ))}
            </View>
          </View>
        ) : null}
        {error ? <Text style={styles.errorText}>{error}</Text> : null}
        <TouchableOpacity
          style={[styles.button, connecting ? styles.buttonDisabled : null]}
          disabled={connecting || disconnecting || syncing}
          onPress={() => void connectGmail()}
        >
          <Text style={styles.buttonText}>
            {connecting ? "Opening Gmail..." : gmailConnection ? "Reconnect Gmail" : "Connect Gmail"}
          </Text>
        </TouchableOpacity>
        {gmailConnection ? (
          <>
            <TouchableOpacity
              style={[styles.secondaryButton, syncing ? styles.buttonDisabled : null]}
              disabled={syncing || connecting || disconnecting}
              onPress={() => void syncGmail()}
            >
              <Text style={styles.secondaryButtonText}>
                {syncing ? "Syncing Gmail..." : "Sync Gmail"}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.secondaryButton, disconnecting ? styles.buttonDisabled : null]}
              disabled={disconnecting || connecting || syncing}
              onPress={() => void disconnectGmail()}
            >
              <Text style={styles.secondaryButtonText}>
                {disconnecting ? "Disconnecting..." : "Disconnect Gmail"}
              </Text>
            </TouchableOpacity>
          </>
        ) : null}
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    borderColor: "#d4d4d8",
    borderRadius: 20,
    padding: 24,
    backgroundColor: "#ffffff",
    gap: 12,
    marginBottom: 16,
  },
  eyebrow: {
    fontSize: 12,
    textTransform: "uppercase",
    color: "#0f766e",
    fontWeight: "700",
    letterSpacing: 1,
  },
  email: {
    fontSize: 22,
    fontWeight: "700",
    color: "#18181b",
  },
  copy: {
    fontSize: 16,
    lineHeight: 22,
    color: "#3f3f46",
  },
  button: {
    marginTop: 8,
    borderRadius: 14,
    backgroundColor: "#18181b",
    paddingVertical: 14,
    alignItems: "center",
  },
  buttonDisabled: {
    opacity: 0.6,
  },
  buttonText: {
    color: "#ffffff",
    fontSize: 16,
    fontWeight: "600",
  },
  secondaryButton: {
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#d4d4d8",
    paddingVertical: 14,
    alignItems: "center",
    backgroundColor: "#fafaf9",
  },
  secondaryButtonText: {
    color: "#18181b",
    fontSize: 16,
    fontWeight: "600",
  },
  loadingRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  statusText: {
    fontSize: 15,
    color: "#52525b",
  },
  connectionCard: {
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#d4d4d8",
    backgroundColor: "#fafaf9",
    padding: 14,
    gap: 4,
  },
  connectionTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: "#18181b",
  },
  connectionMeta: {
    fontSize: 14,
    color: "#52525b",
  },
  successText: {
    color: "#166534",
    fontSize: 14,
    fontWeight: "600",
  },
  errorText: {
    color: "#b91c1c",
    fontSize: 14,
  },
  candidatesList: {
    gap: 12,
    marginTop: 8,
  },
  candidateCard: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#e7e5e4",
    backgroundColor: "#ffffff",
    padding: 12,
    gap: 6,
  },
  candidateTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: "#18181b",
  },
  candidateSnippet: {
    fontSize: 14,
    color: "#52525b",
    lineHeight: 20,
  },
  candidateActions: {
    flexDirection: "row",
    gap: 16,
    alignItems: "center",
    marginTop: 4,
  },
  inlineLink: {
    color: "#0f766e",
    fontSize: 15,
    fontWeight: "600",
  },
  destructiveLink: {
    color: "#dc2626",
    fontSize: 15,
    fontWeight: "600",
  },
});
