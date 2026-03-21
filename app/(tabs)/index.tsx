import { useFocusEffect } from "expo-router";
import { useCallback } from "react";

import {
  DashboardDuplicateReviewCard,
  DashboardHeader,
  DashboardHeroCard,
  DashboardHighlightsCard,
  DashboardRecentReceiptsCard,
  DashboardReminderCard,
  DashboardSearchCard,
  DashboardState,
} from "@/src/components/dashboard-cards";
import { ScreenContainer } from "@/src/components/screen-container";
import { useDashboardInsights } from "@/src/hooks/use-dashboard-insights";
import { useReceipts } from "@/src/hooks/use-receipts";

export default function HomeScreen() {
  const { receipts, items, loading, refreshing, error, reload } = useReceipts({
    enablePolling: false,
    includeItems: true,
  });
  const insights = useDashboardInsights(receipts, items);

  useFocusEffect(
    useCallback(() => {
      void reload({ silent: true });
    }, [reload]),
  );

  return (
    <ScreenContainer
      scrollable
      refreshing={refreshing}
      onRefresh={() => {
        void reload({ silent: true });
      }}
    >
      <DashboardHeader />
      <DashboardSearchCard />
      <DashboardState loading={loading} error={error} />
      {!loading && !error ? (
        <>
          <DashboardHeroCard insights={insights} />
          <DashboardHighlightsCard insights={insights} />
          <DashboardDuplicateReviewCard insights={insights} />
          <DashboardRecentReceiptsCard insights={insights} />
          <DashboardReminderCard insights={insights} />
        </>
      ) : null}
    </ScreenContainer>
  );
}
