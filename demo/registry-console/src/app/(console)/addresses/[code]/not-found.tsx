import { ButtonLink } from "@/components/ui/button";
import { RouteMessage } from "@/components/ui/route-message";
import { getDict } from "@/i18n/server";

export default async function RecordNotFound() {
  const { t } = await getDict();
  return (
    <RouteMessage title={t.record.notFound} body={t.record.notFoundLead}>
      <ButtonLink href="/addresses" variant="primary">
        {t.addresses.title}
      </ButtonLink>
    </RouteMessage>
  );
}
