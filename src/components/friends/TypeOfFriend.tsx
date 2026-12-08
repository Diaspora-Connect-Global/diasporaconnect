import { FC } from "react";
import { useTranslations } from "next-intl";
import { FriendActionButtons, FriendButtonType } from "./FriendActionButtons";
import { friendMenuOptions, type FriendMenuOption } from "./friendMenu";

export type FriendType =
    | "friends"
    | "suggested"
    | "request-received"
    | "request-sent"
    | "blocked";

interface TypeOfFriendProps {
    userId: string;
    type: FriendType;
    className?: string;
    connectionId: string;
    onConnectionAction?: () => void;
}

/**
 * Returns button configuration based on friend type. `type` is the server's
 * connection status for the viewer and this person (getProfile), so "Remove
 * friend" is offered only to accepted friends; everyone else can be blocked.
 */
const getButtonsForType = (type: FriendType): {
    buttons: FriendButtonType[];
    dropdownOptions?: FriendMenuOption[];
} => {
    switch (type) {
        case "friends":
            return { buttons: ["message", "dropdown"], dropdownOptions: friendMenuOptions(true) };

        case "suggested":
            return { buttons: ["addFriend", "dropdown"], dropdownOptions: friendMenuOptions(false) };

        case "request-received":
            return { buttons: ["accept", "ignore", "dropdown"], dropdownOptions: friendMenuOptions(false) };

        case "request-sent":
            return { buttons: ["cancelRequest", "dropdown"], dropdownOptions: friendMenuOptions(false) };

        case "blocked":
            return { buttons: [] };

        default:
            return { buttons: [] };
    }
};

export const TypeOfFriend: FC<TypeOfFriendProps> = ({
    userId,
    type,
    connectionId,
    className = "mt-4",
    onConnectionAction,
}) => {
    const t = useTranslations("friends");
    const { buttons, dropdownOptions } = getButtonsForType(type);

    // Blocked: show label only, no actions
    if (type === "blocked") {
        return (
            <div className={className}>
                <p className="text-sm text-text-secondary italic">
                    {t("youHaveBlockedThisUser") || "You have blocked this user."}
                </p>
            </div>
        );
    }

    // Don't render anything if there are no buttons (e.g., viewing own profile)
    if (buttons.length === 0) {
        return null;
    }

    return (
        <div className={className}>
            <FriendActionButtons
                userId={userId}
                connectionId={connectionId}
                buttonsToShow={buttons}
                dropdownOptions={dropdownOptions}
                className="flex space-x-2 justify-start"
                onConnectionAction={onConnectionAction}
            />
        </div>
    );
};