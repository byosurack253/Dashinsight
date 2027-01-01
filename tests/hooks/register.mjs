import { register } from 'node:module';
import { pathToFileURL } from 'node:url';

register('./resolve.mjs', pathToFileURL('./tests/hooks/register.mjs'));
