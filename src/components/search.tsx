import {
  SearchDialog,
  SearchDialogClose,
  SearchDialogContent,
  SearchDialogHeader,
  SearchDialogIcon,
  SearchDialogInput,
  SearchDialogList,
  SearchDialogOverlay,
  type SharedProps,
} from 'fumadocs-ui/components/dialog/search';
import { useStaticSearch } from 'fumadocs-core/search/client';
import { useI18n } from 'fumadocs-ui/contexts/i18n';

const basePath = import.meta.env.BASE_URL.replace(/\/+$/, '');

export default function DefaultSearchDialog({ tag, ...props }: SharedProps & { tag?: string }) {
  const { locale } = useI18n(); // (optional) for i18n
  const search = useStaticSearch({
    locale,
    tag,
    from: tag ? `${basePath}/search/${encodeURIComponent(tag)}` : undefined,
  });

  return (
    <SearchDialog {...search} {...props}>
      <SearchDialogOverlay />
      <SearchDialogContent>
        <SearchDialogHeader>
          <SearchDialogIcon />
          <SearchDialogInput />
          <SearchDialogClose />
        </SearchDialogHeader>
        <SearchDialogList />
      </SearchDialogContent>
    </SearchDialog>
  );
}
