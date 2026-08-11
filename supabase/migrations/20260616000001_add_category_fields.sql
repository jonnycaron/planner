-- Add category column to tasks and habits for Work / Personal split on Today view

alter table tasks
  add column category text not null
  check (category in ('work', 'personal'))
  default 'personal';

alter table habits
  add column category text not null
  check (category in ('work', 'personal'))
  default 'personal';
