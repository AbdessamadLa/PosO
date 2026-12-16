import nx from '@nx/eslint-plugin';

const frameworkImports = [
  '@nestjs/*',
  '@prisma/*',
  'prisma',
  '@angular/*',
  '@angular-architects/*',
  '@tauri-apps/*',
  'pg',
  'mysql2',
  'better-sqlite3',
];

const eslintConfig = [
  ...nx.configs['flat/base'],
  ...nx.configs['flat/typescript'],
  ...nx.configs['flat/javascript'],
  {
    ignores: [
      '**/dist',
      '**/out-tsc',
      '**/coverage',
      '**/test-output',
      '**/vitest.config.*.timestamp*',
    ],
  },
  {
    files: ['**/*.ts', '**/*.tsx', '**/*.js', '**/*.jsx'],
    rules: {
      '@nx/enforce-module-boundaries': [
        'error',
        {
          // Shared libraries are consumed as TypeScript source through path
          // mappings; they are intentionally not compiled as separate packages.
          enforceBuildableLibDependency: false,
          allow: ['^.*/eslint(\\.base)?\\.config\\.[cm]?[jt]s$'],
          depConstraints: [
            { sourceTag: 'type:app', onlyDependOnLibsWithTags: ['type:lib'] },
            {
              sourceTag: 'type:lib',
              onlyDependOnLibsWithTags: ['type:lib', 'type:tool'],
            },
            {
              sourceTag: 'type:tool',
              onlyDependOnLibsWithTags: ['type:lib', 'type:tool'],
            },
            {
              sourceTag: 'scope:shared',
              onlyDependOnLibsWithTags: ['scope:shared'],
            },
            {
              sourceTag: 'scope:api',
              onlyDependOnLibsWithTags: ['scope:api', 'scope:shared'],
            },
            {
              sourceTag: 'scope:web',
              onlyDependOnLibsWithTags: ['scope:shared', 'scope:web'],
            },
            {
              sourceTag: 'scope:desktop',
              onlyDependOnLibsWithTags: ['scope:shared', 'scope:desktop'],
            },
            {
              sourceTag: 'scope:mobile',
              onlyDependOnLibsWithTags: ['scope:shared'],
            },
            {
              sourceTag: 'scope:infra',
              onlyDependOnLibsWithTags: ['scope:infra', 'scope:shared'],
            },
            {
              sourceTag: 'domain:core',
              bannedExternalImports: frameworkImports,
            },
            {
              sourceTag: 'domain:contracts',
              bannedExternalImports: frameworkImports,
            },
            {
              sourceTag: 'domain:licensing',
              bannedExternalImports: frameworkImports,
            },
            {
              sourceTag: 'domain:sync',
              bannedExternalImports: frameworkImports,
            },
            {
              sourceTag: 'domain:database',
              bannedExternalImports: ['@angular/*', '@tauri-apps/*'],
            },
            {
              sourceTag: 'domain:ui',
              bannedExternalImports: ['@nestjs/*', '@prisma/*', 'prisma', 'pg'],
            },
            {
              sourceTag: 'domain:auth',
              bannedExternalImports: ['@nestjs/*', '@prisma/*', 'prisma', 'pg'],
            },
          ],
        },
      ],
    },
  },
  {
    files: [
      '**/*.ts',
      '**/*.tsx',
      '**/*.cts',
      '**/*.mts',
      '**/*.js',
      '**/*.jsx',
      '**/*.cjs',
      '**/*.mjs',
    ],
    rules: {},
  },
];

export default eslintConfig;
