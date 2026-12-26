<?php

namespace App\Http\Controllers;

use App\Repositories\PictureRepository;
use App\Services\AttachmentStorage;
use Symfony\Component\HttpFoundation\Response;

class PictureController
{
    public function __construct(
        private AttachmentStorage $storage,
        private PictureRepository $pictureRepository,
    ) {
    }

    public function download(int $id)
    {
        $picture = $this->pictureRepository->find($id);
        $path = $picture ? $this->storage->path($picture) : null;
        if (!$path || !is_file($path)) {
            return new Response(status: Response::HTTP_NOT_FOUND);
        }

        return new Response(content: file_get_contents($path), headers: [
            'Content-Type' => $picture->mime,
            'Content-Disposition' => "attachment; filename=$picture->name",
            'Content-Length' => filesize($path),
        ]);
    }
}
