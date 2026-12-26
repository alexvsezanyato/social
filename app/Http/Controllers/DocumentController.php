<?php

namespace App\Http\Controllers;

use App\Repositories\DocumentRepository;
use App\Services\AttachmentStorage;
use Symfony\Component\HttpFoundation\Response;

class DocumentController
{
    public function __construct(
        private AttachmentStorage $storage,
        private DocumentRepository $documentRepository,
    ) {
    }

    public function download(int $id)
    {
        $document = $this->documentRepository->find($id);
        $path = $document ? $this->storage->path($document) : null;
        if (!$path || !is_file($path)) {
            return new Response(status: Response::HTTP_NOT_FOUND);
        }

        return new Response(content: file_get_contents($path), headers: [
            'Content-Type' => $document->mime,
            'Content-Disposition' => "attachment; filename=$document->name",
            'Content-Length' => filesize($path),
        ]);
    }
}
