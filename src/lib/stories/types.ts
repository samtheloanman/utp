import type { EditorialLens, FundingModel } from '@/lib/news/sources';

/** Public response types for the news and discussion pages. */

export type LensGroup = 'left' | 'center' | 'right' | 'independent';

export interface CoverageOutlet {
  name: string;
  domain: string;
  /** The outlet's story, not its home page. */
  url: string;
  lens: EditorialLens;
  ownerType: FundingModel;
}

export interface CoverageExcerpt {
  outlet: string;
  url: string;
  /** The outlet's own words, unedited. */
  excerpt: string;
}

/** Outlets that covered the same event within 72 hours, one story each. */
export interface StoryCoverage {
  totalSources: number;
  countsByLens: Record<LensGroup, number>;
  outletsByLens: Record<LensGroup, CoverageOutlet[]>;
  rawExcerptsByLens: Record<LensGroup, CoverageExcerpt[]>;
  /** At least three outlets, with left or right entirely missing while the other is present. */
  isBlindspot: boolean;
}

export interface StoryDto extends StoryCoverage {
  id: string;
  title: string;
  url: string;
  sourceId: string;
  sourceName: string;
  lens: EditorialLens;
  rawExcerpt: string;
  thumbnailUrl: string | null;
  topicSlug: string | null;
  /** Shared by stories about the same event, so a feed can show them as one card. Null when there is no other. */
  eventId: string | null;
  commentCount: number;
  publishedAt: string;
  updatedAt: string;
}

export interface StoryPage {
  stories: StoryDto[];
  nextCursor: string | null;
}

export interface CommentDto {
  id: string;
  parent_id: string | null;
  body: string;
  created_at: string;
  author_name: string;
  reply_count: number;
}

export interface CommentPage {
  comments: CommentDto[];
  nextCursor: string | null;
}

export interface HotTopicDto {
  id: string;
  /** Set for the seeded regional topics; null for community issues. */
  slug: string | null;
  title: string;
  category: string;
  voteCount: number;
  commentCount: number;
}
