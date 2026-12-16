import { ContentEditor } from "@/components/admin/content/content-editor";
import { getContentSections } from "@/data/queries";

export default async function ContentPage() {
  return <ContentEditor initialSections={await getContentSections()} />;
}
