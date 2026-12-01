import React, { FC, useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  TextStyle,
  View,
  ViewStyle,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import moment from "moment";
import { ProfileTabStackScreenProps } from "../../navigators";
import { EmptyNotice, SectionTitle, Text, TopBar } from "../../components";
import {
  AdminWithdrawal,
  WithdrawalStatus,
  adminApi,
  formatUsd,
} from "../../api/api";
import { colors, typography } from "../../theme";

interface AdminWithdrawalsScreenProps extends ProfileTabStackScreenProps<"AdminWithdrawals"> {}

const FILTERS: { value: WithdrawalStatus; label: string }[] = [
  { value: "pending", label: "Pending" },
  { value: "paid", label: "Paid" },
  { value: "rejected", label: "Rejected" },
];

/**
 * People asking to be paid. The app does not send money: staff pay it themselves using the details shown,
 * then mark it paid. Rejecting puts the money back in the person's balance. Both ask first.
 */
export const AdminWithdrawalsScreen: FC<AdminWithdrawalsScreenProps> =
  function AdminWithdrawalsScreen({ navigation }) {
    const insets = useSafeAreaInsets();
    const [status, setStatus] = useState<WithdrawalStatus>("pending");
    const [rows, setRows] = useState<AdminWithdrawal[]>([]);
    const [counts, setCounts] = useState<Record<
      WithdrawalStatus,
      number
    > | null>(null);
    const [page, setPage] = useState(1);
    const [pages, setPages] = useState(1);
    const [hasLoaded, setHasLoaded] = useState(false);
    const [error, setError] = useState("");
    const [asking, setAsking] = useState<{
      id: number;
      next: "paid" | "rejected";
    } | null>(null);
    const [changingId, setChangingId] = useState<number | null>(null);
    // An answer for a filter left behind must not replace the newest one
    const latestRequest = useRef(0);

    const load = useCallback(
      async (nextPage: number) => {
        const request = ++latestRequest.current;
        const result = await adminApi.withdrawals(status, nextPage);
        if (request !== latestRequest.current) return;
        setHasLoaded(true);
        if (!result.ok) {
          setError(result.error.message);
          return;
        }
        setError("");
        setRows((current) =>
          nextPage === 1
            ? result.data.results
            : [...current, ...result.data.results],
        );
        setCounts(result.data.counts);
        setPage(result.data.page);
        setPages(result.data.pages);
      },
      [status],
    );

    useEffect(() => {
      setHasLoaded(false);
      setAsking(null);
      load(1);
    }, [load]);

    async function change(id: number, next: "paid" | "rejected") {
      setChangingId(id);
      setError("");
      const result = await adminApi.setWithdrawalStatus(id, next);
      setChangingId(null);
      setAsking(null);
      if (result.ok) load(1);
      else setError(result.error.fieldErrors.status ?? result.error.message);
    }

    return (
      <View style={$screen}>
        <TopBar onBack={() => navigation.goBack()} />
        <FlatList
          data={rows}
          keyExtractor={(row) => String(row.id)}
          contentContainerStyle={[$list, { paddingBottom: insets.bottom + 30 }]}
          onEndReachedThreshold={0.5}
          onEndReached={() => {
            if (page < pages) load(page + 1);
          }}
          ListHeaderComponent={
            <View>
              <SectionTitle title="Withdrawals" />
              <View style={$filters}>
                {FILTERS.map((filter) => (
                  <Pressable
                    key={filter.value}
                    onPress={() => setStatus(filter.value)}
                    accessibilityRole="button"
                    accessibilityState={{ selected: status === filter.value }}
                    style={[$chip, status === filter.value && $chipOn]}
                  >
                    <Text
                      text={
                        counts
                          ? `${filter.label} (${counts[filter.value]})`
                          : filter.label
                      }
                      style={[
                        $chipText,
                        status === filter.value && $chipTextOn,
                      ]}
                    />
                  </Pressable>
                ))}
              </View>
              {!!error && !!rows.length && <Text text={error} style={$error} />}
            </View>
          }
          renderItem={({ item }) => (
            <View style={$card}>
              <Text text={formatUsd(item.amount)} style={$amount} />
              <Text
                text={`${item.user.name} · ${moment(item.created_at).format("D MMM YYYY")}`}
                style={$meta}
                numberOfLines={1}
              />
              <Text text="Pay to" style={$label} />
              <Text text={item.payout_details} style={$details} selectable />

              {item.status === "pending" &&
                (changingId === item.id ? (
                  <ActivityIndicator color={colors.theme} style={$changing} />
                ) : asking?.id === item.id ? (
                  <View>
                    <Text
                      text={
                        asking.next === "paid"
                          ? "Mark as paid? Only do this after you have sent the money."
                          : "Reject this? The money goes back to their balance."
                      }
                      style={$ask}
                    />
                    <View style={$actions}>
                      <Pressable
                        onPress={() => change(item.id, asking.next)}
                        accessibilityRole="button"
                        style={[$action, $actionRed]}
                      >
                        <Text
                          text={
                            asking.next === "paid"
                              ? "Yes, mark paid"
                              : "Yes, reject"
                          }
                          style={$actionRedText}
                        />
                      </Pressable>
                      <Pressable
                        onPress={() => setAsking(null)}
                        accessibilityRole="button"
                        style={[$action, $actionQuiet]}
                      >
                        <Text text="Cancel" style={$actionQuietText} />
                      </Pressable>
                    </View>
                  </View>
                ) : (
                  <View style={$actions}>
                    <Pressable
                      onPress={() => setAsking({ id: item.id, next: "paid" })}
                      accessibilityRole="button"
                      style={[$action, $actionRed]}
                    >
                      <Text text="Mark paid" style={$actionRedText} />
                    </Pressable>
                    <Pressable
                      onPress={() =>
                        setAsking({ id: item.id, next: "rejected" })
                      }
                      accessibilityRole="button"
                      style={[$action, $actionQuiet]}
                    >
                      <Text text="Reject" style={$actionQuietText} />
                    </Pressable>
                  </View>
                ))}
            </View>
          )}
          ListEmptyComponent={
            !hasLoaded ? (
              <ActivityIndicator
                size="large"
                color={colors.theme}
                style={$loading}
              />
            ) : (
              <EmptyNotice
                icon={error ? "exclamation-circle" : "bank"}
                text={error || "No withdrawals here."}
              />
            )
          }
        />
      </View>
    );
  };

const $screen: ViewStyle = {
  flex: 1,
  backgroundColor: colors.background,
};

const $list: ViewStyle = {
  paddingHorizontal: 16,
  paddingTop: 22,
};

const $filters: ViewStyle = {
  flexDirection: "row",
  flexWrap: "wrap",
  gap: 8,
  marginBottom: 12,
};

const $chip: ViewStyle = {
  paddingVertical: 7,
  paddingHorizontal: 12,
  borderRadius: 16,
  backgroundColor: "#F1F1F4",
};

const $chipOn: ViewStyle = {
  backgroundColor: colors.theme,
};

const $chipText: TextStyle = {
  fontFamily: typography.primary.medium,
  fontSize: 13,
  lineHeight: 18,
  color: colors.design.heading,
};

const $chipTextOn: TextStyle = {
  color: colors.white,
};

const $error: TextStyle = {
  fontSize: 13,
  lineHeight: 18,
  color: colors.error,
  marginBottom: 8,
};

const $loading: ViewStyle = {
  marginTop: 50,
};

const $card: ViewStyle = {
  backgroundColor: colors.white,
  borderRadius: 16,
  borderWidth: 1,
  borderColor: "#F0F0F0",
  padding: 14,
  marginBottom: 12,
};

const $amount: TextStyle = {
  fontFamily: typography.primary.semiBold,
  fontSize: 20,
  lineHeight: 26,
  color: colors.design.heading,
};

const $meta: TextStyle = {
  fontSize: 13,
  lineHeight: 18,
  color: colors.design.cardLabel,
};

const $label: TextStyle = {
  fontFamily: typography.primary.medium,
  fontSize: 12,
  lineHeight: 16,
  color: colors.design.cardLabel,
  marginTop: 10,
};

const $details: TextStyle = {
  fontSize: 14,
  lineHeight: 20,
  color: colors.design.heading,
};

const $changing: ViewStyle = {
  marginTop: 12,
};

const $ask: TextStyle = {
  fontSize: 13,
  lineHeight: 18,
  color: colors.design.heading,
  marginTop: 12,
};

const $actions: ViewStyle = {
  flexDirection: "row",
  gap: 8,
  marginTop: 12,
};

const $action: ViewStyle = {
  flex: 1,
  height: 40,
  borderRadius: 10,
  alignItems: "center",
  justifyContent: "center",
};

const $actionRed: ViewStyle = {
  backgroundColor: colors.theme,
};

const $actionRedText: TextStyle = {
  fontFamily: typography.primary.semiBold,
  fontSize: 14,
  lineHeight: 20,
  color: colors.white,
};

const $actionQuiet: ViewStyle = {
  backgroundColor: "#F2F2F4",
};

const $actionQuietText: TextStyle = {
  fontFamily: typography.primary.medium,
  fontSize: 14,
  lineHeight: 20,
  color: colors.design.heading,
};
