import { BadRequestException } from '@nestjs/common';
import type {
  Prisma,
  ChatHistoryPolicy,
} from '../../generated/prisma/client.js';
export const policies = [
  'FULL_AVAILABLE',
  'FROM_JOIN',
  'RECENT_30_DAYS',
] as const;
export function disclosure(policy: ChatHistoryPolicy) {
  return {
    FULL_AVAILABLE:
      'Available history is visible, including before joining; older policy epochs retain their restrictions.',
    FROM_JOIN:
      'History begins at your current admission; older policy epochs retain their restrictions.',
    RECENT_30_DAYS:
      'History in this policy epoch is limited to the rolling previous 30 days; older epochs retain their restrictions.',
  }[policy];
}
export function historyWhere(
  roomId: string,
  admittedAt: Date,
  now: Date,
): Prisma.ChatMessageWhereInput {
  return {
    roomId,
    epochId: { not: null },
    OR: [
      { epoch: { policy: 'FULL_AVAILABLE' } },
      { epoch: { policy: 'FROM_JOIN' }, createdAt: { gte: admittedAt } },
      {
        epoch: { policy: 'RECENT_30_DAYS' },
        createdAt: { gte: new Date(now.getTime() - 30 * 86400000) },
      },
    ],
  };
}
export function normalizeText(value: string) {
  const text = value.normalize('NFC').replaceAll('\r\n', '\n');
  if (
    !text.trim() ||
    [...text].length > 4000 ||
    /[\u0000-\u0008\u000b-\u001f\u007f]|[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/u.test(
      text,
    )
  )
    throw new BadRequestException();
  return text;
}
export function emojiValue(value: string) {
  if (
    [...value].length > 32 ||
    !/^(?:\p{Regional_Indicator}{2}|[0-9#*]\uFE0F?\u20E3|\p{Extended_Pictographic}(?:\uFE0F|\p{Emoji_Modifier}|\u200D\p{Extended_Pictographic})*)$/u.test(
      value,
    )
  )
    throw new BadRequestException();
  return value;
}

export function messageText(value: string | undefined, files: number) {
  if ((value === undefined || value === '') && files > 0) return '';
  if (typeof value !== 'string') throw new BadRequestException();
  return normalizeText(value);
}
