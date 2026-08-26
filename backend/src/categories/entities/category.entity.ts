import { Column, Entity, PrimaryGeneratedColumn, Unique } from 'typeorm';

@Entity('category')
@Unique('UQ_category_name', ['name'])
@Unique('UQ_category_slug', ['slug'])
export class Category {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'varchar', length: 255 })
  slug: string;
}
