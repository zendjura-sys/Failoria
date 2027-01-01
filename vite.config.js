import { defineConfig } from 'vite';
import laravel from 'laravel-vite-plugin';
import react from '@vitejs/plugin-react';

export default defineConfig({
    plugins: [
        laravel({ input: ['resources/css/site.css', 'resources/js/site/main.jsx', 'resources/css/admin.css', 'resources/js/admin/main.jsx'], refresh: true }),
        react(),
    ],
    server: { watch: { ignored: ['**/storage/framework/views/**'] } },
});
