<?php

namespace App\Services;

use App\Entities\Document;
use App\Entities\Picture;
use App\Support\Paths;
use Psr\Log\LoggerInterface;
use Symfony\Component\HttpFoundation\File\Exception\FileException;
use Symfony\Component\HttpFoundation\File\UploadedFile;

class AttachmentStorage
{
    public function __construct(
        private Paths $paths,
        private LoggerInterface $logger,
    ) {
    }

    public function path(Document|Picture $attachment): string
    {
        $directory = $attachment instanceof Document ? 'documents' : 'pictures';
        return $this->paths->upload.'/'.$directory.'/'.$attachment->id;
    }

    public function store(Document|Picture $attachment, UploadedFile $file): string
    {
        $path = $this->path($attachment);
        if (file_exists($path)) {
            throw new FileException('Attachment already exists.');
        }

        $file->move(dirname($path), basename($path));
        return $path;
    }

    /** @param list<string> $paths */
    public function remove(array $paths): void
    {
        foreach ($paths as $path) {
            if (is_file($path) && !@unlink($path)) {
                $this->logger->error('Cannot delete attachment {path}', ['path' => $path]);
            }
        }
    }
}
