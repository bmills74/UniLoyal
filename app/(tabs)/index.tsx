import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";

import {
  DashboardDuplicateReviewCard,
  DashboardHeader,
  DashboardHeroCard,
  DashboardHighlightsCard,
  DashboardRecentReceiptsCard,
  DashboardReminderCard,
  DashboardSearchCard,
  DashboardSpendingPatternsCard,
  DashboardState,
} from "@/src/components/dashboard-cards";
import { ScreenContainer } from "@/src/components/screen-container";
import { useDashboardInsights } from "@/src/hooks/use-dashboard-insights";
import { useReceipts } from "@/src/hooks/use-receipts";
import { addMonths, isSameMonth } from "@/src/lib/dashboard";

export default function HomeScreen() {
  const [selectedMonth, setSelectedMonth] = useState(() => new Date());
  const { receipts, items, loading, refreshing, error, reload } = useReceipts({
    enablePolling: false,
    includeItems: true,
  });
  const insights = useDashboardInsights(receipts, items, selectedMonth);
  const canGoNextMonth = !isSameMonth(selectedMonth, new Date());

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
          <DashboardHeroCard
            insights={insights}
            canGoNextMonth={canGoNextMonth}
            onPreviousMonth={() => setSelectedMonth((current) => addMonths(current, -1))}
            onNextMonth={() => setSelectedMonth((current) => addMonths(current, 1))}
          />
          <DashboardHighlightsCard insights={insights} />
          <DashboardSpendingPatternsCard insights={insights} />
          <DashboardDuplicateReviewCard insights={insights} />
          <DashboardRecentReceiptsCard insights={insights} />
          <DashboardReminderCard insights={insights} />
        </>
      ) : null}
    </ScreenContainer>
  );
}
