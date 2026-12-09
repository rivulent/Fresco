'use client';

import { CalendarX } from 'lucide-react';

import { defineMessages } from '@codaco/app-i18n/messages';
import {
  AppI18nProvider,
  AppMessage,
  useLocaleCatalog,
} from '@codaco/app-i18n/react';
import Surface from '@codaco/fresco-ui/layout/Surface';
import Heading from '@codaco/fresco-ui/typography/Heading';
import Paragraph from '@codaco/fresco-ui/typography/Paragraph';
import { completionLocale } from '~/app/(interview)/interview/_components/InterviewCompleted';
import { useFrescoLocale } from '~/i18n/FrescoI18nProvider';
import { frescoLocales, frescoTimeZone } from '~/i18n/locales';
import { frescoCatalogSource } from '~/src/locales/catalogs';

function Expired() {
  return (
    <Surface className="flex h-screen flex-col items-center justify-center">
      <CalendarX className="text-warning mb-4 size-12" aria-hidden />
      <Heading level="h1">
        <AppMessage message={messages.title} />
      </Heading>
      <Paragraph>
        <AppMessage message={messages.message} />
      </Paragraph>
    </Surface>
  );
}

/**
 * RIVULENT-FORK: shown in place of an interview whose window has closed.
 * Like the thank-you page, it speaks the language the participant chose in
 * the interview's own menu where Fresco has a catalog for it.
 */
export default function InterviewExpired({
  language,
}: {
  language?: string | null;
}) {
  const host = useFrescoLocale();
  const locale = completionLocale(language, host.locale);
  const catalog = useLocaleCatalog(frescoCatalogSource, locale);
  if (catalog.locale === host.locale) return <Expired />;
  const direction =
    frescoLocales.find((entry) => entry.locale === catalog.locale)?.direction ??
    'ltr';
  return (
    <AppI18nProvider
      locale={catalog.locale}
      locales={frescoLocales}
      messages={catalog.messages}
      timeZone={frescoTimeZone}
      manageDocument={false}
    >
      <div lang={catalog.locale} dir={direction}>
        <Expired />
      </div>
    </AppI18nProvider>
  );
}

const messages = defineMessages({
  message: {
    id: 'fresco.participantPages.interviewExpired.message',
    defaultMessage: 'The time available to complete this interview has ended.',
    description:
      'Participant-facing explanation shown when an interview can no longer be completed because its time window has closed.',
  },

  title: {
    id: 'fresco.participantPages.interviewExpired.title',
    defaultMessage: 'This interview is closed',
    description:
      'Participant-facing heading shown when an interview can no longer be completed because its time window has closed.',
  },
});
