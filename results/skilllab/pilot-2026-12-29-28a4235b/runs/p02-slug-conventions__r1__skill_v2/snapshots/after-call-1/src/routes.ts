import type { Article, Tag } from './content/types';
import { slugForArticle } from './slugs/article';
import { slugForTag } from './slugs/tag';

export const articlePath = (article: Article): string => `/articles/${slugForArticle(article.title)}`;

export const tagPath = (tag: Tag): string => `/tags/${slugForTag(tag.name)}`;
