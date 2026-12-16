"use client";
import { useEffect } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { RouteMessage } from "@/components/ui/route-message";
import { useI18n } from "@/i18n/client";

export default function ConsoleError({ error, retry }: { error: unknown; retry: () => void }) {
  const { t } = useI18n();
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <RouteMessage title={t.common.errorTitle} body={t.common.errorBody}>
      <Button variant="primary" onClick={() => retry()}>
        {t.common.retry}
      </Button>
      <ButtonLink href="/" variant="secondary">
        {t.nav.overview}
      </ButtonLink>
    </RouteMessage>
  );
}
