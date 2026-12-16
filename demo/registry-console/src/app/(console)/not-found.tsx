import { ButtonLink } from "@/components/ui/button";
import { RouteMessage } from "@/components/ui/route-message";
import { getDict } from "@/i18n/server";

export default async function NotFound() {
  const { t } = await getDict();
  return (
    <RouteMessage title={t.common.notFoundTitle} body={t.common.notFoundBody}>
      <ButtonLink href="/" variant="primary">
        {t.nav.overview}
      </ButtonLink>
    </RouteMessage>
  );
}
