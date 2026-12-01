import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { MessageSquare, X } from 'lucide-react';

export interface MessageNotificationItem {
  id: string;
  roomId: string;
  roomName: string;
  hasPassword: boolean;
  senderName: string;
  avatarColor: string;
  avatarEmoji: string;
  content: string;
}

interface NotificationToastProps {
  notification: MessageNotificationItem | null;
  onClickNotification: (notif: MessageNotificationItem) => void;
  onDismiss: () => void;
}

export const NotificationToast: React.FC<NotificationToastProps> = React.memo(({
  notification,
  onClickNotification,
  onDismiss,
}) => {
  return (
    <div className="fixed bottom-4 right-4 z-50 pointer-events-none">
      <AnimatePresence mode="wait">
        {notification && (
          <motion.div
            key={notification.id}
            initial={{ opacity: 0, x: 28 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 28 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="pointer-events-auto w-80 max-w-[calc(100vw-2rem)]"
          >
            <div
              role="button"
              tabIndex={0}
              onClick={() => onClickNotification(notification)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onClickNotification(notification);
                }
              }}
              className="group relative overflow-hidden flex items-start gap-3 p-3.5 pb-4 rounded-xl bg-[#2b2d31] border border-white/12 shadow-xl hover:bg-[#313338] hover:border-amber-400/40 transition-colors cursor-pointer text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
            >
              <div
                className="w-10 h-10 rounded-xl flex items-center justify-center text-lg shrink-0 shadow-inner"
                style={{ backgroundColor: notification.avatarColor }}
              >
                {notification.avatarEmoji}
              </div>

              <div className="flex-1 min-w-0 pr-5">
                <div className="flex items-center gap-1.5 text-xs">
                  <span className="font-bold text-zinc-100 truncate">
                    {notification.senderName}
                  </span>
                  <span aria-hidden="true" className="text-zinc-500">·</span>
                  <span className="text-amber-300 font-medium truncate flex items-center gap-1">
                    <MessageSquare className="w-3 h-3 shrink-0" />
                    {notification.roomName}
                  </span>
                </div>
                <p className="mt-1 text-xs text-zinc-300 line-clamp-2 leading-relaxed break-words">
                  {notification.content.startsWith('data:image/gif;base64,')
                    ? '🎞️ GIF 이미지'
                    : notification.content}
                </p>
              </div>

              <button
                type="button"
                aria-label="알림 닫기"
                onClick={(e) => {
                  e.stopPropagation();
                  onDismiss();
                }}
                className="absolute top-2.5 right-2.5 w-6 h-6 rounded-md text-zinc-500 hover:text-zinc-100 hover:bg-white/10 flex items-center justify-center transition-colors cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>

              {/* 4.5s Auto-dismiss progress bar */}
              <motion.div
                key={`bar-${notification.id}`}
                initial={{ scaleX: 1 }}
                animate={{ scaleX: 0 }}
                transition={{ duration: 4.5, ease: 'linear' }}
                className="absolute bottom-0 left-0 right-0 h-0.5 origin-left bg-amber-400/80"
              />
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
});
