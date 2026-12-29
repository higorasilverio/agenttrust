export type Article = {
  id: string;
  title: string;
  /** Tag names, as the editor typed them. */
  tags: string[];
};

export type Tag = {
  name: string;
};
