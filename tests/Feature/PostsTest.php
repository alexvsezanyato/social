<?php

use Symfony\Component\HttpFoundation\Request;

beforeEach(function () {
    $this->register('Alice', 35);
    $this->register('Bob', 20);
    $this->login('Alice');
});

it('returns the created post and attachments, then removes its files and comments', function () {
    $request = Request::create('/api/posts', 'POST', ['text' => 'Example'], files: [
        'documents' => [$this->upload('one.txt')],
        'pictures' => [$this->upload('two.jpg')],
    ]);
    $response = $this->send($request);
    expect($response->getStatusCode())->toBe(201);
    $post = json_decode($response->getContent(), true, flags: JSON_THROW_ON_ERROR);
    expect($post['documents'][0]['name'])->toBe('one.txt')
        ->and($post['pictures'][0]['name'])->toBe('two.jpg')
        ->and($this->json('GET', '/api/posts/1')->getContent())->toBe($response->getContent())
        ->and($this->send(Request::create('/pictures/1/download'))->getContent())->toBe('Example contents')
        ->and($this->send(Request::create('/documents/1/download'))->getContent())->toBe('Example contents');

    $this->json('POST', '/api/post-comments', ['postId' => 1, 'text' => 'Hello']);
    expect($this->json('DELETE', '/api/posts/1')->getStatusCode())->toBe(204)
        ->and($this->json('GET', '/api/posts/1')->getStatusCode())->toBe(404)
        ->and($this->json('GET', '/api/post-comments/1')->getStatusCode())->toBe(404)
        ->and(glob($this->uploads.'/*/*'))->toBe([]);
});

it('uses the comment author everywhere, including both feeds', function () {
    $this->send(Request::create('/api/posts', 'POST', ['text' => 'Alice post']));
    $this->send(Request::create('/auth/logout'));
    $this->login('Bob');
    $response = $this->json('POST', '/api/post-comments', ['postId' => 1, 'text' => 'Bob comment']);
    expect($response->getStatusCode())->toBe(201);
    $comment = json_decode($response->getContent(), true, flags: JSON_THROW_ON_ERROR);
    expect($comment['author'])->toBe(['id' => 2, 'login' => 'Bob', 'age' => 20, 'public' => ''])
        ->and($this->json('GET', '/api/post-comments/1')->getContent())->toBe($response->getContent())
        ->and($this->json('DELETE', '/api/posts/1')->getStatusCode())->toBe(403);

    foreach (['/api/posts/1', '/api/posts?authorId=1', '/api/recommended-posts'] as $path) {
        $result = json_decode($this->json('GET', $path)->getContent(), true, flags: JSON_THROW_ON_ERROR);
        $post = $result[0] ?? $result;
        expect($post['author']['login'])->toBe('Alice')
            ->and($post['comments'])->toBe([$comment]);
    }
});

it('rolls back the post and only removes files moved by this request', function () {
    mkdir($this->uploads.'/pictures');
    file_put_contents($this->uploads.'/pictures/1', 'Existing');
    $response = $this->send(Request::create('/api/posts', 'POST', ['text' => 'Example'], files: [
        'documents' => [$this->upload('one.txt')],
        'pictures' => [$this->upload('two.jpg')],
    ]));

    expect($response->getStatusCode())->toBe(500)
        ->and($response->getContent())->toBe('')
        ->and($this->json('GET', '/api/posts')->getContent())->toBe('[]')
        ->and(is_file($this->uploads.'/documents/1'))->toBeFalse()
        ->and(file_get_contents($this->uploads.'/pictures/1'))->toBe('Existing');
});

it('checks every upload before moving files or saving the post', function () {
    $first = $this->upload('ok.txt');
    $broken = new Symfony\Component\HttpFoundation\File\UploadedFile(
        '', 'incomplete.jpg', error: UPLOAD_ERR_PARTIAL, test: true,
    );
    $response = $this->send(Request::create('/api/posts', 'POST', ['text' => 'Example'], files: [
        'documents' => [$first],
        'pictures' => [$broken],
    ]));

    expect($response->getStatusCode())->toBe(400)
        ->and($first->isFile())->toBeTrue()
        ->and($this->json('GET', '/api/posts')->getContent())->toBe('[]');
});
