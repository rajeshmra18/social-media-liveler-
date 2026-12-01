import React, { FC, useCallback, useState } from "react";
import { observer } from "mobx-react-lite";
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  TextStyle,
  View,
  ViewStyle,
} from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import FontAwesome from "@expo/vector-icons/FontAwesome";
import moment from "moment";
import { HomeTabStackScreenProps } from "../../navigators";
import {
  EarningsHero,
  EmptyNotice,
  SectionTitle,
  Text,
  TopBar,
} from "../../components";
import { useStores } from "../../models";
import { colors, typography } from "../../theme";
import {
  ApiEarningEntry,
  ApiEarnings,
  earningsApi,
  formatUsd,
} from "../../api/api";

interface EarningsScreenProps extends HomeTabStackScreenProps<"Earnings"> {}

const ENTRY_LOOK: Record<
  ApiEarningEntry["kind"],
  { icon: "play-circle" | "bank" | "undo"; label: string }
> = {
  view: { icon: "play-circle", label: "Ad view" },
  withdrawal: { icon: "bank", label: "Withdrawal" },
  refund: { icon: "undo", label: "Withdrawal returned" },
};

const STATUS_WORDS = { pending: "waiting", paid: "paid", rejected: "rejected" };

/**
 * Your earnings from watching ads: the balance, how far it is to a withdrawal, the button to ask for one,
 * and everything that changed the balance. The admin team pays a withdrawal and marks it.
 */
export const EarningsScreen: FC<EarningsScreenProps> = observer(
  function EarningsScreen({ navigation }) {
    const {
      userProfile: { setEarnings, profile },
    } = useStores();
    const [summary, setSummary] = useState<ApiEarnings | null>(null);
    const [entries, setEntries] = useState<ApiEarningEntry[]>([]);
    const [cursor, setCursor] = useState<string | null>(null);
    const [error, setError] = useState("");
    const [isConfirming, setIsConfirming] = useState(false);
    const [isSending, setIsSending] = useState(false);
    const [sendError, setSendError] = useState("");

    const load = useCallback(async () => {
      const [answer, history] = await Promise.all([
        earningsApi.summary(),
        earningsApi.history(),
      ]);
      if (answer.ok) {
        setSummary(answer.data);
        setEarnings(answer.data.balance, answer.data.today);
        setError("");
      } else {
        setError(answer.error.message);
      }
      if (history.ok) {
        setEntries(history.data.results);
        setCursor(history.data.next_cursor);
      }
    }, [setEarnings]);

    useFocusEffect(
      useCallback(() => {
        load();
      }, [load]),
    );

    const loadMore = async () => {
      if (!cursor) return;
      const result = await earningsApi.history(cursor);
      if (!result.ok) return;
      setEntries((current) => [...current, ...result.data.results]);
      setCursor(result.data.next_cursor);
    };

    const withdraw = async () => {
      setIsSending(true);
      setSendError("");
      const result = await earningsApi.withdraw();
      setIsSending(false);
      setIsConfirming(false);
      if (result.ok) load();
      else setSendError(result.error.message);
    };

    const openPayoutDetails = () =>
      navigation
        .getParent()
        ?.navigate("Profile", { screen: "EditProfile", initial: false });

    const header = (
      <View style={$cards}>
        <SectionTitle title="Earnings Report" />
        <EarningsHero />
        {!summary && !error && (
          <ActivityIndicator color={colors.theme} style={$loading} />
        )}
        {!summary && !!error && (
          <EmptyNotice icon="exclamation-circle" text={error} />
        )}
        {!!summary && (
          <WithdrawCard
            summary={summary}
            payoutDetails={profile?.payout_details ?? ""}
            isConfirming={isConfirming}
            isSending={isSending}
            error={sendError}
            onAsk={() => {
              setSendError("");
              setIsConfirming(true);
            }}
            onCancel={() => setIsConfirming(false)}
            onConfirm={withdraw}
            onOpenPayoutDetails={openPayoutDetails}
          />
        )}
        {!!summary && <Text text="History" style={$historyTitle} />}
      </View>
    );

    return (
      <View style={$screen}>
        <TopBar onBack={() => navigation.goBack()} />
        <FlatList
          data={entries}
          keyExtractor={(entry) => String(entry.id)}
          contentContainerStyle={$list}
          ListHeaderComponent={header}
          ListEmptyComponent={
            summary ? (
              <Text
                text="Watch ads in Clips to start earning."
                style={$noHistory}
              />
            ) : undefined
          }
          onEndReachedThreshold={0.5}
          onEndReached={loadMore}
          renderItem={({ item }) => {
            const look = ENTRY_LOOK[item.kind];
            const isOut = item.amount.startsWith("-");
            const detail =
              item.ad_title ??
              (item.kind === "withdrawal" && item.status
                ? STATUS_WORDS[item.status]
                : "");
            return (
              <View style={$entry}>
                <View style={$entryIcon}>
                  <FontAwesome
                    name={look.icon}
                    size={15}
                    color={colors.theme}
                  />
                </View>
                <View style={$entryText}>
                  <Text
                    text={detail ? `${look.label} · ${detail}` : look.label}
                    style={$entryLabel}
                    numberOfLines={1}
                  />
                  <Text
                    text={moment(item.created_at).format("D MMM YYYY, h:mm A")}
                    style={$entryDate}
                  />
                </View>
                <Text
                  text={`${isOut ? "" : "+"}${formatUsd(item.amount)}`}
                  style={[$amount, isOut && $amountOut]}
                />
              </View>
            );
          }}
        />
      </View>
    );
  },
);

function WithdrawCard({
  summary,
  payoutDetails,
  isConfirming,
  isSending,
  error,
  onAsk,
  onCancel,
  onConfirm,
  onOpenPayoutDetails,
}: {
  summary: ApiEarnings;
  payoutDetails: string;
  isConfirming: boolean;
  isSending: boolean;
  error: string;
  onAsk: () => void;
  onCancel: () => void;
  onConfirm: () => void;
  onOpenPayoutDetails: () => void;
}) {
  const { rules } = summary;
  const target = Number(rules.withdraw_at);
  const progress = Math.min(1, Number(summary.balance) / target);
  const canWithdraw = Number(summary.withdrawable) > 0;

  return (
    <View style={$withdraw}>
      <Text
        text={`${formatUsd(summary.balance)} of ${formatUsd(rules.withdraw_at)}`}
        style={$withdrawTitle}
      />
      <View style={$bar}>
        <View style={[$barFill, { width: `${progress * 100}%` }]} />
      </View>
      <Text
        text={`Each ad you watch for ${rules.watch_seconds} seconds earns ${formatUsd(rules.per_view)}, once a day per ad.`}
        style={$rule}
      />

      {summary.pending_withdrawal ? (
        <Text
          text={`Your withdrawal of ${formatUsd(summary.pending_withdrawal)} is waiting for the admin team.`}
          style={$waiting}
        />
      ) : !canWithdraw ? (
        <Text
          text={`Withdraw from ${formatUsd(rules.withdraw_at)}. Below that, what you earned before this month unlocks on the 1st, from ${formatUsd(rules.unlock_at)}.`}
          style={$rule}
        />
      ) : !summary.has_payout_details ? (
        <Pressable
          onPress={onOpenPayoutDetails}
          accessibilityRole="button"
          style={({ pressed }) => [$button, pressed && { opacity: 0.8 }]}
        >
          <Text text="Add payout details to withdraw" style={$buttonText} />
        </Pressable>
      ) : isConfirming ? (
        <View>
          <Text
            text={`Send ${formatUsd(summary.withdrawable)} to: ${payoutDetails}`}
            style={$confirmText}
          />
          <Pressable
            onPress={onConfirm}
            disabled={isSending}
            accessibilityRole="button"
            style={({ pressed }) => [$button, pressed && { opacity: 0.8 }]}
          >
            {isSending ? (
              <ActivityIndicator size="small" color={colors.white} />
            ) : (
              <Text text="Confirm withdrawal" style={$buttonText} />
            )}
          </Pressable>
          <Pressable
            onPress={onCancel}
            disabled={isSending}
            accessibilityRole="button"
            style={({ pressed }) => [
              $button,
              $buttonQuiet,
              pressed && { opacity: 0.8 },
            ]}
          >
            <Text text="Cancel" style={$buttonQuietText} />
          </Pressable>
        </View>
      ) : (
        <Pressable
          onPress={onAsk}
          accessibilityRole="button"
          style={({ pressed }) => [$button, pressed && { opacity: 0.8 }]}
        >
          <Text
            text={`Withdraw ${formatUsd(summary.withdrawable)}`}
            style={$buttonText}
          />
        </Pressable>
      )}
      {!!error && <Text text={error} style={$error} />}
    </View>
  );
}

const $screen: ViewStyle = {
  flex: 1,
  backgroundColor: colors.white,
};

const $list: ViewStyle = {
  paddingBottom: 40,
};

const $cards: ViewStyle = {
  marginHorizontal: 16,
  marginTop: 22,
};

const $loading: ViewStyle = {
  marginTop: 30,
};

const $withdraw: ViewStyle = {
  backgroundColor: colors.white,
  borderRadius: 18,
  borderWidth: 1,
  borderColor: "#F0F0F0",
  padding: 16,
  marginTop: 16,
};

const $withdrawTitle: TextStyle = {
  fontFamily: typography.primary.semiBold,
  fontSize: 16,
  lineHeight: 22,
  color: colors.design.heading,
};

const $bar: ViewStyle = {
  height: 8,
  borderRadius: 4,
  backgroundColor: "#F1E3E4",
  overflow: "hidden",
  marginTop: 10,
  marginBottom: 10,
};

const $barFill: ViewStyle = {
  height: "100%",
  borderRadius: 4,
  backgroundColor: colors.theme,
};

const $rule: TextStyle = {
  fontSize: 13,
  lineHeight: 18,
  color: colors.design.cardLabel,
  marginBottom: 4,
};

const $waiting: TextStyle = {
  fontFamily: typography.primary.medium,
  fontSize: 14,
  lineHeight: 20,
  color: colors.theme,
  marginTop: 8,
};

const $confirmText: TextStyle = {
  fontFamily: typography.primary.medium,
  fontSize: 14,
  lineHeight: 20,
  color: colors.design.heading,
  marginTop: 8,
};

const $button: ViewStyle = {
  height: 46,
  borderRadius: 12,
  backgroundColor: colors.theme,
  alignItems: "center",
  justifyContent: "center",
  marginTop: 12,
};

const $buttonText: TextStyle = {
  fontFamily: typography.primary.semiBold,
  fontSize: 15,
  lineHeight: 20,
  color: colors.white,
};

const $buttonQuiet: ViewStyle = {
  backgroundColor: "#F2F2F4",
  marginTop: 8,
};

const $buttonQuietText: TextStyle = {
  fontFamily: typography.primary.medium,
  fontSize: 15,
  lineHeight: 20,
  color: colors.design.heading,
};

const $error: TextStyle = {
  fontSize: 13,
  lineHeight: 18,
  color: colors.error,
  marginTop: 8,
};

const $historyTitle: TextStyle = {
  fontFamily: typography.primary.semiBold,
  fontSize: 16,
  lineHeight: 22,
  color: colors.design.heading,
  marginTop: 22,
  marginBottom: 8,
};

const $noHistory: TextStyle = {
  fontSize: 14,
  lineHeight: 20,
  color: colors.design.cardLabel,
  textAlign: "center",
  marginTop: 16,
};

const $entry: ViewStyle = {
  flexDirection: "row",
  alignItems: "center",
  gap: 12,
  paddingVertical: 10,
  paddingHorizontal: 16,
};

const $entryIcon: ViewStyle = {
  width: 36,
  height: 36,
  borderRadius: 18,
  backgroundColor: colors.design.cardPink,
  alignItems: "center",
  justifyContent: "center",
};

const $entryText: ViewStyle = {
  flex: 1,
};

const $entryLabel: TextStyle = {
  fontFamily: typography.primary.medium,
  fontSize: 14,
  lineHeight: 19,
  color: colors.design.heading,
};

const $entryDate: TextStyle = {
  fontSize: 12,
  lineHeight: 16,
  color: colors.design.cardLabel,
};

const $amount: TextStyle = {
  fontFamily: typography.primary.semiBold,
  fontSize: 14,
  lineHeight: 19,
  color: "#1E8E4E",
};

const $amountOut: TextStyle = {
  color: colors.design.heading,
};
