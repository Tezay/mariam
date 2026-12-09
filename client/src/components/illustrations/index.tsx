import type { ComponentType, SVGProps } from 'react';
import { cn } from '@/lib/utils';
import Calendar from '@/assets/illustrations/calendar.svg?react';
import Catalogue from '@/assets/illustrations/catalogue.svg?react';
import Closures from '@/assets/illustrations/closures.svg?react';
import ErrorDrawing from '@/assets/illustrations/error.svg?react';
import Forbidden from '@/assets/illustrations/forbidden.svg?react';
import News from '@/assets/illustrations/news.svg?react';
import NoService from '@/assets/illustrations/no-service.svg?react';
import NotFound from '@/assets/illustrations/not-found.svg?react';
import Photo from '@/assets/illustrations/photo.svg?react';
import Reviews from '@/assets/illustrations/reviews.svg?react';
import Search from '@/assets/illustrations/search.svg?react';
import Service from '@/assets/illustrations/service.svg?react';
import Stats from '@/assets/illustrations/stats.svg?react';
import Team from '@/assets/illustrations/team.svg?react';
import UpcomingMenu from '@/assets/illustrations/upcoming-menu.svg?react';

type IllustrationProps = { className?: string };

function illustration(Drawing: ComponentType<SVGProps<SVGSVGElement>>) {
  return function Illustration({ className }: IllustrationProps) {
    return (
      <Drawing
        className={cn('h-auto w-40 shrink-0', className)}
        aria-hidden="true"
        focusable="false"
      />
    );
  };
}

export const CalendarIllustration = illustration(Calendar);
export const CatalogueIllustration = illustration(Catalogue);
export const ClosuresIllustration = illustration(Closures);
export const ErrorIllustration = illustration(ErrorDrawing);
export const ForbiddenIllustration = illustration(Forbidden);
export const NewsIllustration = illustration(News);
export const NoServiceIllustration = illustration(NoService);
export const NotFoundIllustration = illustration(NotFound);
export const PhotoIllustration = illustration(Photo);
export const ReviewsIllustration = illustration(Reviews);
export const SearchIllustration = illustration(Search);
export const ServiceIllustration = illustration(Service);
export const StatsIllustration = illustration(Stats);
export const TeamIllustration = illustration(Team);
export const UpcomingMenuIllustration = illustration(UpcomingMenu);
