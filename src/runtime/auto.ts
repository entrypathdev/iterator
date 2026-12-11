/**
 * Side-effect entry: start Iterator with whatever playlist the page carries.
 *
 *   <script type="module" src="/node_modules/@entrypath/iterator/dist/runtime/auto.js"></script>
 *
 * With the Vite plugin you don't need this; the plugin starts Iterator itself.
 */
import { start } from './index.ts';

void start();
