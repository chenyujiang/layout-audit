#!/usr/bin/env node
import { Command } from 'commander';

const program = new Command();

program
  .name('layout-audit')
  .description(
    'Crawl a site and run heuristic layout checks across several viewports, ' +
      'producing an HTML report with annotated screenshots.',
  )
  .version('0.1.0');

program
  .command('crawl')
  .description('Crawl a site and audit the layout of every page it reaches.')
  .argument('<url>', 'entry point to crawl, e.g. https://www.example.com/')
  .option('-c, --config <path>', 'path to layout-audit.config.ts')
  .option('--anonymous-only', 'skip the authenticated pass', false)
  .option('--max-pages <n>', 'override the crawl budget', Number)
  .action((url: string, options: Record<string, unknown>) => {
    console.log('crawl', { url, options });
  });

program
  .command('login')
  .description(
    'Open a headed browser so you can log in by hand, then store the session ' +
      'as auth/<host>.json for later crawls to reuse.',
  )
  .argument('<url>', 'site to log in to, e.g. https://www.example.com/')
  .option('-c, --config <path>', 'path to layout-audit.config.ts')
  .action((url: string, options: Record<string, unknown>) => {
    console.log('login', { url, options });
  });

program.parse();
