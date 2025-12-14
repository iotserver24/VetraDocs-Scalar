import { defineConfig } from 'vite';

export default defineConfig({
    build: {
        lib: {
            entry: 'src/index.ts',
            name: 'VetradocsScalar',
            fileName: 'vetradocs-scalar',
            formats: ['es', 'umd']
        },
        outDir: 'dist',
    },
    define: {
        'process.env.NODE_ENV': '"production"'
    }
});
